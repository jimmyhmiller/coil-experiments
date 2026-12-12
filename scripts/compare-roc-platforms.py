#!/usr/bin/env python3
"""Differential test of selected upstream Roc programs against safe-cli ports."""

import argparse
import json
import platform
import shutil
import subprocess
import tempfile
from collections import Counter
from dataclasses import dataclass
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
APP = ROOT / "examples/platforms/roc-compare"
REVISIONS = {
    "examples": "0e4861707807274b2772ff37128f0fa87a78a5cb",
    "basic-cli": "5838246e64074af9ecba1e9e0b749cd914cce57f",
}


@dataclass(frozen=True)
class Case:
    label: str
    args: tuple = ()
    stdin: bytes = b""
    file: bytes | None = None
    size: int | None = None
    status: tuple = (0, 0)
    different: tuple = ()


# Compare raw bytes, including error messages. Each exception below names the
# fields expected to differ. Even a change that closes a gap needs a review.
BOTH_FAIL = (1, 1)
ERROR = ("stderr",)
RESULT = ("status", "stdout", "stderr")


def file_cases(example, first_only):
    path = ("input.txt",)
    yield Case("Upstream input.txt", path, file=(example / "input.txt").read_bytes())
    yield Case("No path", status=BOTH_FAIL)
    yield Case("Missing file", path, status=BOTH_FAIL, different=ERROR)
    yield Case("Empty file", path, file=b"", status=BOTH_FAIL if first_only else (0, 0),
               different=ERROR if first_only else ())
    yield Case("Blank first line", path, file=b"\nnext\n")
    yield Case("No final newline", path, file="café".encode())
    yield Case("CRLF", path, file=b"one\r\ntwo\r\nthree\r\n")
    yield Case("Bad first line", path, file=b"bad\xff\n", status=BOTH_FAIL, different=ERROR)
    yield Case("Bad unread suffix", path, file=b"one\ntwo\n\xff\n")
    yield Case("65 MiB file", path, file=b"one\ntwo\n", size=65 * 1024**2)
    yield Case("Parent directory", ("../note.txt",), status=(0, 1), different=RESULT)


def programs(examples, cli):
    yield "HelloWorld", examples / "HelloWorld/main.roc", "hello", [Case("Greeting")]
    yield "CommandLineArgs", examples / "CommandLineArgs/main.roc", "args", [
        Case("Single argument", ("input.txt",)),
        Case("No arguments", status=BOTH_FAIL),
        Case("Extra arguments", ("one", "two")),
        Case("Empty argument", ("",)),
        Case("Unicode and spaces", ("café 🌱",)),
        Case("Quotes and backslashes", ('a "b" \\c',)),
    ]
    yield "FizzBuzz", examples / "FizzBuzz/main.roc", "fizz_buzz", [Case("Numbers 1 through 100")]
    yield "LeastSquares", examples / "LeastSquares/main.roc", "least_squares", [Case("Threshold 1000")]
    yield "hello.roc", cli / "hello.roc", "greet", [
        Case("Named", ("Ada",)), Case("Default name"), Case("Empty name", ("",)),
        Case("First of two", ("Zoë", "Lovelace")),
    ]
    yield "stdin-basic.roc", cli / "stdin-basic.roc", "prompt", [
        Case("Two names", stdin=b"Ada\nLovelace\n"),
        Case("Unicode without final LF", stdin="Renée\nMüller".encode()),
        Case("No input", status=BOTH_FAIL),
        Case("Missing last name", stdin=b"Ada\n", status=BOTH_FAIL),
        Case("Blank first name", stdin=b"\nTuring\n", status=BOTH_FAIL),
        Case("Blank last name", stdin=b"Alan\n\n", status=BOTH_FAIL),
        Case("CRLF", stdin=b"Ada\r\nLovelace\r\n"),
    ]
    yield "stdin-pipe.roc", cli / "stdin-pipe.roc", "number_lines", [
        Case("Piped lines", stdin=b"one\ntwo\n"),
        Case("Empty input"), Case("Blank line", stdin=b"one\n\nthree\n"),
        Case("No final newline", stdin=b"one\ntwo"),
        Case("Unicode", stdin="🌱\ncafé\n".encode()),
        Case("CRLF", stdin=b"one\r\ntwo\r\n"),
        Case("Invalid UTF-8, then valid", stdin=b"one\n\xff\nthree\n"),
    ]
    yield "LoopEffect", examples / "LoopEffect/main.roc", "sum", [
        Case("Upstream numbers.txt", stdin=(examples / "LoopEffect/numbers.txt").read_bytes()),
        Case("Empty input"), Case("Signed without final LF", stdin=b"+11\n-7"),
        Case("Prefixes and separators", stdin=b"0xff\n0B11\n-0o7\n1_000\n"),
        Case("Minimum i64", stdin=b"-9223372036854775808\n"),
        Case("Maximum i64", stdin=b"9223372036854775807\n"),
        Case("High out of range", stdin=b"9223372036854775808\n", status=BOTH_FAIL),
        Case("Low out of range", stdin=b"-9223372036854775809\n", status=BOTH_FAIL),
        Case("Not a number", stdin=b"1\nabc\n2\n", status=BOTH_FAIL),
        Case("Blank line", stdin=b"1\n\n", status=BOTH_FAIL),
        Case("Consecutive separators", stdin=b"1__2\n", status=BOTH_FAIL),
        Case("Addition overflow", stdin=b"9223372036854775807\n1\n", status=BOTH_FAIL, different=ERROR),
        Case("CRLF", stdin=b"1\r\n2\r\n"),
        Case("Invalid UTF-8, then valid", stdin=b"1\n\xff\n3\n", status=BOTH_FAIL, different=ERROR),
    ]
    for name, port in [("CommandLineArgsFile", "first_line"), ("Streams", "streams")]:
        yield name, examples / name / "main.roc", port, list(file_cases(examples / name, port == "first_line"))
    yield "file-read-write.roc", cli / "file-read-write.roc", "round_trip", [
        Case("Write, read, delete", different=("files",)),
    ]


def command(argv, cwd, *, refusal=None):
    result = subprocess.run(argv, cwd=cwd, capture_output=True, timeout=180)
    log = (result.stdout + result.stderr).decode("utf-8", "replace")
    if refusal is None:
        ok = result.returncode == 0
    else:
        ok = result.returncode == 1 and refusal in log
    if not ok:
        raise RuntimeError(f"{argv} exited {result.returncode}, expected {refusal or 'success'}\n{log}")
    return log.strip()


def upstream(tmp, name):
    repo = tmp / name
    repo.mkdir()
    command(["git", "init", "-q"], repo)
    command(["git", "fetch", "-q", "--depth=1", f"https://github.com/roc-lang/{name}.git",
             REVISIONS[name]], repo)
    command(["git", "checkout", "--detach", "-q", REVISIONS[name]], repo)
    return repo / "examples"


def observe(executable, case, cwd):
    cwd.mkdir()
    if case.file is not None:
        with (cwd / "input.txt").open("wb") as f:
            f.write(case.file)
            if case.size is not None:
                f.truncate(case.size)
    result = subprocess.run([executable, *case.args], cwd=cwd, input=case.stdin,
                            capture_output=True, timeout=30)
    # Every input file is read-only in these programs. Include every other
    # file left in the scratch directory in the comparison.
    files = {str(p.relative_to(cwd)): p.read_bytes() for p in cwd.rglob("*")
             if p.is_file() and p != cwd / "input.txt"}
    return dict(status=result.returncode, stdout=result.stdout, stderr=result.stderr, files=files)


def compare(tmp, rbin, cbin, case):
    with tempfile.TemporaryDirectory(dir=tmp) as d:
        root = Path(d)
        (root / "note.txt").write_bytes(b"parent\n")
        left = observe(rbin, case, root / "roc")
        right = observe(cbin, case, root / "coil")
    differences = tuple(k for k in left if left[k] != right[k])
    statuses = (left["status"], right["status"])
    if differences != case.different or statuses != case.status:
        raise RuntimeError(f"{case.label}: expected {case.status}, {case.different}\n"
                           f"Roc {left}\nCoil {right}")
    if differences == ("files",) and (left["files"] or right["files"] != {"out.txt": b"a string!"}):
        raise RuntimeError("The read/write example left unexpected files")
    if case.different == ERROR:
        if not left["stderr"] or not right["stderr"]:
            raise RuntimeError(f"{case.label}: expected both programs to report the failure")
        if b"\xff" in (case.file or case.stdin) and b"invalid UTF-8 at byte" not in right["stderr"]:
            raise RuntimeError(f"{case.label}: missing decoding error")
    if case.args == ("../note.txt",) and b"outside the sandbox" not in right["stderr"]:
        raise RuntimeError("The expected path diagnostic is absent")
    if not left["stdout"] and not left["stderr"]:
        raise RuntimeError("The upstream program produced no output")
    return dict(label=case.label, args=case.args, stdin=case.stdin, file=case.file, size=case.size,
                roc=left, coil=right, differences=differences)


def source_lines(path):
    # The two Roc files with tests have only single-line expect statements.
    ignored = ("#", "expect ") if path.suffix == ".roc" else (";",)
    lines = [s.strip() for s in path.read_text().splitlines()]
    return sum(bool(line) and not line.startswith(ignored) for line in lines)


def check_boundaries(tmp, roc, coil):
    pure = tmp / "pure.roc"
    pure.write_text('app [main!] { roc: "0.1.0" }\n'
                    'greet : Str -> {}\ngreet = |name| echo!(name)\n'
                    'main! = |_| {\n    greet("Ada")\n    Ok({})\n}\n')
    command([roc, "check", pure], tmp, refusal="effectful, but a pure function is expected")
    for port, deny in [("hello", "stdout"), ("first_line", "read-files"),
                       ("sum", "stdin"), ("round_trip", "write-files")]:
        command([coil, "check", f"src/{port}.coil", "--lint-param", f"platform.deny={deny}"],
                APP, refusal=f"needs the authority '{deny}'")
    command([coil, "check", "src/hello.coil", "--lint-param", "platform.deny=read-files"], APP)
    command([coil, "check", "src/sum.coil", "--lint-param", "platform.deny=read-files"], APP)
    command([coil, "check", "src/first_line.coil", "--lint-param", "platform.deny=stdin"], APP)
    fixtures = ROOT / "tests/platforms/safe-cli/app"
    command([coil, "check", "../breaks_rules.coil"], fixtures, refusal="lent exclusively while it is lent")
    print("Verified Roc purity, four capability refusals, three unused denials and safe borrowing.")


def run(tmp, roc, coil):
    rversion = command([roc, "version"], tmp)
    cversion = command([coil, "--version"], tmp)
    if rversion != "Roc compiler version 0.1.0":
        raise RuntimeError(f"Expected Roc 0.1.0, got {rversion}")
    print(rversion, cversion, sep="\n", flush=True)
    examples, cli = upstream(tmp, "examples"), upstream(tmp, "basic-cli")
    results = []
    counts = Counter()
    for name, src, port, cases in programs(examples, cli):
        rbin, cbin = tmp / "roc-app", tmp / "coil-app"
        for path in (rbin, cbin):
            path.unlink(missing_ok=True)
        if port in ("fizz_buzz", "least_squares"):
            command([roc, "test", src], src.parent)
        command([roc, "build", "--opt=speed", src, f"--output={rbin}"], src.parent)
        csrc = APP / f"src/{port}.coil"
        command([coil, "build", "--release", csrc, "-o", cbin], APP)
        pairs = [compare(tmp, rbin, cbin, case) for case in cases]
        matched = sum(not case["differences"] for case in pairs)
        for case in pairs:
            fields = case["differences"]
            counts["exact" if not fields else "stderr only" if fields == ERROR else "other"] += 1
        print(f"{name:22} {matched:2}/{len(cases):2} exact   "
              f"{source_lines(src):2} / {source_lines(csrc):2} source lines", flush=True)
        for case in pairs:
            if case["differences"]:
                print(f"  {case['label']}: {', '.join(case['differences'])}")
        results.append(dict(name=name, src=str(src.relative_to(tmp)), port=port, cases=pairs,
                            lines=[source_lines(src), source_lines(csrc)],
                            bytes=[rbin.stat().st_size, cbin.stat().st_size]))
    helpers = {p.name: source_lines(p) for p in sorted((APP / "src").glob("*.coil"))
               if p.stem not in {app["port"] for app in results}}
    print(f"Coil helper lines {helpers}")
    print(f"{sum(counts.values())} cases: {dict(counts)}", flush=True)
    check_boundaries(tmp, roc, coil)
    return dict(roc=rversion, coil=cversion, revisions=REVISIONS, machine=platform.platform(),
                helpers=helpers, programs=results, totals=dict(counts))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--roc", default="roc", help="Roc 0.1.0 executable")
    parser.add_argument("--coil", default="coil")
    parser.add_argument("--json", type=Path, help="write captured results to this file")
    args = parser.parse_args()
    tools = []
    for exe in (args.roc, args.coil):
        path = shutil.which(exe)
        if not path:
            parser.error(f"cannot find {exe}")
        tools.append(Path(path).absolute())
    with tempfile.TemporaryDirectory(prefix="roc-compare-") as d:
        report = run(Path(d), *tools)
    if args.json:
        args.json.write_text(json.dumps(report, indent=2, ensure_ascii=False,
                                         default=lambda b: b.decode("utf-8", "backslashreplace")) + "\n")


if __name__ == "__main__":
    main()
