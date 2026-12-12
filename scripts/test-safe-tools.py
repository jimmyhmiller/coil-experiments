#!/usr/bin/env python3
"""Black-box checks for the four safe-cli filters and their owned input fixture."""

import argparse
import filecmp
import os
from pathlib import Path
import random
import re
import resource
import select
import statistics
import subprocess
import sys
import tempfile

BLOCK = 64 * 1024
LIMIT = 8 * 1024 * 1024
ENV = dict(os.environ, LC_ALL="C")
SYSTEM = {"cat": "/bin/cat", "wc": "/usr/bin/wc", "grep": "/usr/bin/grep", "head": "/usr/bin/head"}


def require(condition, message):
    if not condition:
        raise AssertionError(message)


def run(args, data=b"", **extra):
    return subprocess.run(args, input=data, capture_output=True, timeout=30, env=ENV, **extra)


def check(tool, *args, data=b"", expected=b"", status=0, error=None):
    r = run([BIN / tool, *args], data)
    ok = r.stderr == b"" if error is None else error in r.stderr
    require(r.returncode == status and r.stdout == expected and ok,
            f"{tool} {args} with {len(data)} bytes got {r.returncode}, "
            f"{r.stdout[:150]!r}, {r.stderr[:500]!r}, expected {status}, {expected[:150]!r}, {error!r}")


def compare(tool, args, data):
    # The searcher treats every input as bytes, including a NUL in a record.
    system_args = ["-a", *args] if tool == "grep" else args
    ref = run([SYSTEM[tool], *system_args], data)
    require(not ref.stderr and ref.returncode in ((0, 1) if tool == "grep" else (0,)),
            f"reference {tool} {args} failed: {ref.stderr!r}")
    expected = ref.stdout
    if tool == "wc":
        # Keep the safe-wc example's single spaces and explicit stdin label.
        expected = b" ".join(expected.split()) + b" -\n"
    check(tool, *args, data=data, expected=expected, status=ref.returncode)


def filters():
    payload = (b"abc\r\nxyz\n\x00bad\xff input\n\n\n" + b"word" * (BLOCK // 2)
               + b" across blocks\r\nwho\vis\fthere\tlast")
    for flags in ([], ["-n"], ["-b"], ["-s"], ["-bns"]):
        compare("cat", flags, payload)
    for flags in ([], ["-c"], ["-w"], ["-lc"]):
        for data in (b"", b"abc", b"abc\nxyz", b"a\n\nb\n", b"\n" * BLOCK, payload):
            compare("wc", flags, data)
    for flags in ([], ["-n", "1"], ["-n", "6"], ["-c", "1"], ["-c", str(BLOCK + 1)]):
        compare("head", flags, payload)
    for name in ("cat", "wc", "head"):
        check(name, "-z", status=1, error=b"usage:")
    for n in ("-1", "1_0", "0xff", "9223372036854775808", "bad", ""):
        check("head", "-n", n, status=1, error=b"usage:")
    Path("a").write_bytes(b"abc")
    Path("b").write_bytes(b"def\n\nxyz")
    Path("-name").write_bytes(b"flag\n")
    check("cat", "a", "-", "b", "-", data=b"\n", expected=b"abc\ndef\n\nxyz")
    check("cat", "--", "-name", expected=b"flag\n")
    check("cat", "-n", "a", "b", expected=b"     1\tabcdef\n     2\t\n     3\txyz")
    check("head", "-n", "1", "-", "-", data=b"a\nb\nc\n",
          expected=b"==> - <==\na\n\n==> - <==\nb\n")
    check("head", "-c", "2", "a", "b", expected=b"==> a <==\nab\n==> b <==\nde")
    check("wc", "a", "-", data=b"abc", expected=b"0 1 3 a\n0 1 3 -\n0 2 6 total\n")
    check("cat", "a", "missing", "b", expected=b"abcdef\n\nxyz", status=1, error=b"file not found")
    print("  ok  binary blocks, words across refills, unterminated input, flags and operands", flush=True)


def search():
    data = b"ab\nabc\naba\nabaaba\naabbc\nabbbc\n\n_a._\n1b3\nZzz\n12\nerror\x00\xff\nZ\r\nlast"
    for pattern in ("ab", "abaaba", ".", "^a", "c$", "^$", "a*b", "a.*c", "ab*c",
                    "[a-c]*", "^[^1-9]*$", "[]b]", "[-a]", "z[0-9]*$", r"\.", "b.b", "xyz"):
        for flags in ([], ["-ni"], ["-vc"], ["-x"]):
            compare("grep", [*flags, pattern], data)
    for args in (["-Fn", "a."], ["-F", ""], ["-q", "Z"], ["-q", "none"], ["-m", "2", "b"],
                 ["-in", "^z"], ["-iFx", "AB"], ["-nv", "b"], ["-c", "z"]):
        compare("grep", args, data)
    for bad in ("[", "[z-a]", "ab**", "\\", r"\(x\)", "[[:alpha:]]"):
        check("grep", bad, status=2, error=b"invalid or unsupported pattern")
    check("grep", "-n", r"^ab\+c$", data=data, expected=b"2:abc\n6:abbbc\n")
    check("grep", r"^ab\?c$", data=b"ac\nabc\nabbc\n", expected=b"ac\nabc\n")
    check("grep", "-n", "x", "a", "b", expected=b"b:3:xyz\n")
    check("grep", "-c", "x", "a", "b", expected=b"a:0\nb:1\n")
    check("grep", "-q", "abc", "a", "missing")
    check("grep", "-m", "1", "-", "-", "-", data=b"-a\n-b\n", expected=b"-:-a\n-:-b\n")
    check("grep", "-F", "x", data=b"\xff\x00x\n", expected=b"\xff\x00x\n")
    # Deterministic differential checks on a shared corpus, including empty
    # matches, case folding, repeated characters and overlapping prefixes.
    rng = random.Random(19)
    corpus = b"\n".join(bytes(rng.choices(b"aabbBCz 31", k=rng.randrange(40))) for _ in range(120))
    for _ in range(40):
        body = "".join(rng.choice(["a", "z", ".", "[a-c]", "[^b]", "B", "1"])
                       + rng.choice(["", "", "*"]) for _ in range(rng.randint(1, 6)))
        pattern = rng.choice(["^", ""]) + body + rng.choice(["", "$"])
        compare("grep", [rng.choice(("-n", "-i", "-v", "-x")), pattern], corpus)
    print("  ok  fixed and basic patterns, counts, early exits and C-locale grep comparisons", flush=True)


def live_pipes():
    # Filters that keep running should still forward an available block or
    # matching record before the producer closes its end of the pipe.
    for args, data, expected in [
        (["cat"], b"a\x00\xff", b"a\x00\xff"),
        (["grep", "z"], b"1\nzz\n", b"zz\n"),
    ]:
        with subprocess.Popen([BIN / args[0], *args[1:]], stdin=subprocess.PIPE,
                              stdout=subprocess.PIPE, stderr=subprocess.PIPE) as proc:
            try:
                proc.stdin.write(data)
                proc.stdin.flush()
                prefix = b""
                while len(prefix) < len(expected):
                    ready, _, _ = select.select([proc.stdout], [], [], 5)
                    require(ready, f"{args} waited for EOF before writing")
                    chunk = proc.stdout.read1(128)
                    require(chunk, f"{args} exited before writing its result")
                    prefix += chunk
                require(prefix == expected and proc.poll() is None, f"{args} returned {prefix!r}")
                rest, err = proc.communicate(timeout=5)
                require(proc.returncode == 0 and not rest and not err, f"{args} failed at EOF")
            finally:
                if proc.poll() is None:
                    proc.kill()
    # Do not close the writer until the reader has exited. A fill loop that
    # waits for the rest of its buffer or EOF deadlocks on these examples.
    for args, data, expected in [
        (["head", "-n", "1"], b"first\n", b"first\n"),
        (["head", "-c", "3"], b"abc", b"abc"),
        (["head", "-n", "0"], b"", b""),
        (["grep", "-m", "1", "xx"], b"yy\nxx\n", b"xx\n"),
        (["grep", "-q", "xx"], b"xx\n", b""),
    ]:
        with subprocess.Popen([BIN / args[0], *args[1:]], stdin=subprocess.PIPE,
                              stdout=subprocess.PIPE, stderr=subprocess.PIPE) as proc:
            try:
                proc.stdin.write(data)
                proc.stdin.flush()
                code = proc.wait(timeout=5)
                require(code == 0 and proc.stdout.read() == expected and not proc.stderr.read(),
                        f"{args} stopped incorrectly on an open pipe")
            finally:
                if proc.poll() is None:
                    proc.kill()
    for tool in SYSTEM:
        read, write = os.pipe()
        os.close(read)
        with os.fdopen(write, "wb") as sink:
            args = [BIN / tool] + (["hello"] if tool == "grep" else [])
            r = subprocess.run(args, input=b"hello\n", stdout=sink, stderr=subprocess.PIPE, timeout=5)
        require(r.returncode == (2 if tool == "grep" else 1)
                and b"stdout: write failed" in r.stderr, f"lost {tool} write failure: {r}")
    print("  ok  live pipes and broken stdout", flush=True)


def resources():
    Path("../outside").write_bytes(b"outside\n")
    Path("link").symlink_to("../outside")
    Path("inside").symlink_to("a")
    check("cat", "inside", expected=b"abc")
    for tool in SYSTEM:
        status = 2 if tool == "grep" else 1
        args = ["a"] if tool == "grep" else []
        for path in ("../outside", "link", str(Path("a").resolve())):
            check(tool, *args, path, status=status, error=b"outside the sandbox")
        check(tool, *args, ".", status=status, error=b"read failed")
    Path("invalid").write_bytes(b"ab\xff\n")
    soft, hard = resource.getrlimit(resource.RLIMIT_NOFILE)
    try:
        resource.setrlimit(resource.RLIMIT_NOFILE, (32, hard))
        check("reader", "a", "invalid")
    finally:
        resource.setrlimit(resource.RLIMIT_NOFILE, (soft, hard))
    print("  ok  sandbox, real read failures and 1,024 file drops under a 32-descriptor limit", flush=True)


def large_inputs():
    # Each block contains a word spanning the boundary between adjacent reads.
    block = b"ab " + b"x" * (BLOCK - 14) + b" command\nhi"
    require(len(block) == BLOCK, "test block size")
    blocks = 65 * 1024**2 // BLOCK
    with open("large", "wb") as f:
        for i in range(blocks):
            f.write(block)
    check("head", "-n", "1", "large", expected=block[:-2])
    check("grep", "-c", "command$", "large", expected=f"{blocks}\n".encode())
    check("wc", "large", expected=f"{blocks} {3*blocks + 1} {blocks*BLOCK} large\n".encode())
    with open("copy", "wb") as out:
        r = subprocess.run([BIN / "cat", "large"], stdout=out, stderr=subprocess.PIPE, timeout=30)
    require(r.returncode == 0 and not r.stderr and filecmp.cmp("large", "copy", shallow=False),
            f"failed full-file copy of {blocks*BLOCK} bytes")
    with open("long", "wb") as f:
        f.write(b"ok\n")
        f.write(b"z" * LIMIT + b"\n")
        f.write(b"x" * (LIMIT + 1) + b"\n")
    check("grep", "-m", "1", "ok", "long", expected=b"ok\n")
    check("grep", "-c", "-m", "1", "z", "long", expected=b"1\n")
    check("grep", "-n", "-m", "1", "z", "long", expected=b"2:" + b"z" * LIMIT + b"\n")
    check("grep", "-c", "nomatch", "long", status=2, error=b"line exceeds 8388608 bytes")
    check("head", "-n", "3", "long", expected=Path("long").read_bytes())
    check("wc", "long", expected=f"3 3 {Path('long').stat().st_size} long\n".encode())
    print("  ok  65 MiB through all tools, exact and excessive line lengths", flush=True)


def measure():
    """Optional macOS high-water marks, separate from pass/fail thresholds."""
    if sys.platform != "darwin":
        raise SystemExit("--measure uses the macOS /usr/bin/time -l report")
    block = (b"a " * 511 + b"b\n") * 1024
    print("Median peak resident memory over three runs, in KiB")
    print("input MiB    cat     wc   head   grep")
    for size in (1, 65, 256):
        with open("sample", "wb") as output:
            for _ in range(size):
                output.write(block)
        runs = [
            ("cat", [], None),
            ("wc", [], f"{1024*size} {524288*size} {1048576*size} sample\n".encode()),
            ("head", ["-n", "1"], block[:1024]),
            ("grep", ["-c", "b"], f"{1024*size}\n".encode()),
        ]
        row = [f"{size:9}"]
        for tool, flags, expected in runs:
            peaks = []
            for _ in range(3):
                result = subprocess.run(["/usr/bin/time", "-l", BIN / tool, *flags, "sample"],
                                        stdout=subprocess.DEVNULL if expected is None else subprocess.PIPE,
                                        stderr=subprocess.PIPE, timeout=60, check=True, env=ENV)
                require(result.stdout == expected, f"{tool} measurement produced the wrong output")
                match = re.search(rb"(\d+)\s+maximum resident set size", result.stderr)
                require(match, f"no memory measurement in {result.stderr!r}")
                peaks.append(int(match[1]) // 1024)
            row.append(f"{statistics.median(peaks):6}")
        print(" ".join(row))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("bin_dir", type=Path, help="directory of binaries built by verify-platforms.sh")
    parser.add_argument("--measure", action="store_true", help="also measure peak resident memory on macOS")
    options = parser.parse_args()
    BIN = options.bin_dir.resolve()
    here = Path.cwd()
    with tempfile.TemporaryDirectory(prefix="safe-tools-") as tmp:
        work = Path(tmp) / "sandbox"
        work.mkdir()
        try:
            os.chdir(work)
            filters()
            search()
            live_pipes()
            resources()
            large_inputs()
            if options.measure:
                measure()
        finally:
            os.chdir(here)
