# Roc examples on safe Coil

I built 11 upstream Roc programs unchanged and wrote the corresponding programs
against [safe-cli](../../../src/experiments/safe-platforms/src/cli.coil).
**All 11 produced identical stdout, stderr and exit status on their ordinary
sample runs.** Ten also left the same files behind. Roc deleted `out.txt` after
reading it back. The Coil program could write it and read it, but its platform
offers no delete operation.

The [buffered reader](../SAFE_TOOLS.md) brought exact matches from 46 to
**54 of 64** on the same cases. Seven more differ only in the diagnostic
text on stderr. The remaining three concern filesystem policy and cleanup.

| On the same 64 inputs | Original ports at [5ef5422](https://github.com/jimmyhmiller/coil-experiments/commit/5ef5422) | Buffered ports |
|---|---:|---:|
| All fields identical | 46 | 54 |
| Only stderr differs | 6 | 7 |
| Other input behavior differs | 9 | 0 |
| Path and cleanup behavior differs | 3 | 3 |

## Two examples that drove the change

### Read just the first line

[Roc](https://www.roc-lang.org/examples/CommandLineArgsFile/README) opens a
reader and requests a line.

```roc
reader = File.open_reader!(Path.from_os_str(first_arg)) ? |err| FileReadFailed(first_arg, err)
file_first_line_str = reader.read_line!() ? |err| FileReadFailed(first_arg, err)
```

[Safe Coil](src/first_line.coil) opens a file with its read capability.
The helper returns an owned copy of the one line it needs. The local reader
closes the file on every return.

```coil
(defn first-line! [(files cli/ReadFiles) (mem (ref Lease)) (path (ref (StrIn Lease)))]
  (-> (Result (StrIn Lease) Error))
  (try (let [(mut r) (try! (open-reader! files mem path))]
         (match (try! (read-line! (mut r)))
           (Some [_] (Ok [(StrIn Lease) Error] (clone (Reader::line r))))
           (None [] (Err [(StrIn Lease) Error] (EndOfInput)))))))
```

The previous port read, decoded and copied the entire file into a 64 MiB
lease. On a 65 MiB input that caused exit 75. On an input with a malformed
third line it failed before printing the first line. Both versions of the
program, Roc and safe Coil, now print `one` in these cases. The new port may
prefetch bytes beyond the delimiter, but it only validates the line asked for.

[Streams](src/streams.coil) borrows each line just long enough to print it.
It stops after two lines, preserving the order of effects and ignoring a
malformed third line. The same reader handles a blank line, CRLF, and a final
line with no terminator.

### Sum numbers from stdin

[LoopEffect](https://www.roc-lang.org/examples/LoopEffect/README) and
[sum.coil](src/sum.coil) both print `Sum: 178` for the published input.
They accept the minimum and maximum signed 64-bit integers and reject
numbers just beyond them. Safe Coil's `parse-integer` works on a borrowed
`StrIn Lease`. The program checks for overflow before adding.

For three lines containing `1`, the invalid byte `0xff`, and `3`, the
original Coil port printed `Sum: 1` and exited 0. The host represented both
a read error and EOF as `None`. The reader now returns a typed error. Both
programs exit 1 without a partial sum, with different diagnostic wording.
[Line numbering](src/number_lines.coil) can report the same decoding error
and continue with line three. That program matches Roc byte for byte, even
on malformed input. All three CRLF cases now match.

## What matched

The [comparison harness](../../../scripts/compare-roc-platforms.py) ran each
pair in fresh directories and compared stdout and stderr byte for byte, exit
status and created files. It used the upstream examples' own data and added
failure cases. Several programs test the same platform features, so these counts apply
only to the selected inputs.

| Roc source | Safe Coil port | Exact cases | Roc lines | Coil entry lines | What the cases exercise |
|---|---|---:|---:|---:|---|
| [HelloWorld][hello] | [hello](src/hello.coil) | 1/1 | 7 | 8 | Standard output |
| [CommandLineArgs][args] | [args](src/args.coil) | 6/6 | 17 | 24 | No arguments, Unicode, quoting and extra arguments |
| [FizzBuzz][fizz] | [fizz_buzz](src/fizz_buzz.coil) | 1/1 | 27 | 19 | Full sequence of 100 values |
| [LeastSquares][least] | [least_squares](src/least_squares.coil) | 1/1 | 20 | 16 | Search to 501 |
| [hello.roc][greet] | [greet](src/greet.coil) | 4/4 | 16 | 12 | Default and explicit names |
| [stdin-basic.roc][basic] | [prompt](src/prompt.coil) | 7/7 | 23 | 30 | Two prompts, absent and empty input |
| [stdin-pipe.roc][pipe] | [number_lines](src/number_lines.coil) | 7/7 | 23 | 32 | Blank lines, final line without LF, bad UTF-8 |
| [LoopEffect][sum] | [sum](src/sum.coil) | 12/14 | 39 | 39 | Signed parsing, EOF, invalid input and overflow |
| [CommandLineArgsFile][first] | [first_line](src/first_line.coil) | 7/11 | 28 | 24 | First line, read failures, path policy and size |
| [Streams][streams] | [streams](src/streams.coil) | 8/11 | 53 | 33 | Effect order, first two lines and the unread suffix |
| [file-read-write.roc][write] | [round_trip](src/round_trip.coil) | 0/1 | 15 | 18 | File contents and cleanup |
| **Total** | | **54/64** | **268** | **255** | |

The seven stderr differences concern addition overflow, invalid input,
missing files and the first-line example's empty file. Two trials read
`../note.txt`. Roc basic-cli permitted those paths. Coil confines files to
the working directory. The final trial left `out.txt` after reading it back
because the platform grants no delete operation.

**Source cost.** The earlier ports had 225 entry lines plus 78 lines of
local parsing, formatting and line-handling helpers. The current ports
have 255 entry lines and use the shared libraries. Their ten-line package
manifest is separate. Counts exclude both languages' libraries and hosts,
blank lines, full-line comments and Roc's single-line `expect` tests. The
runner also executes those nine tests. The counts measure application code
and depend on layout, imports and the choice of interfaces.

**Native binaries.** On this Mac the safe Coil executables occupied 53.2–87.6 KiB
each. The four Roc echo executables occupied about 66 KiB each, and the seven
Roc basic-cli executables about 2.2 MiB each. The hosts differ in scope. These
numbers measure file size only.

## Platform and ownership checks

A Roc helper annotated `Str -> {}` that called `echo!` failed with the inferred
type `Str => {}`. In the Coil code, `first-line!` takes a read capability and
`sum!` takes stdin. The application entry receives all five available
capabilities in `Io`. It can pass just the one a helper needs.

Denying `read-files` lets Hello World and the stdin-only sum compile and
rejects `Open::open!` in the first-line program. Denying `stdin` still permits
that file-only program. Denying `stdout`, `stdin` and `write-files` also
rejected the corresponding programs. The same build configuration refused
[mutating a vector while a reference to an element is live](../../../tests/platforms/safe-cli/breaks_rules.coil).
That last result comes from safe Coil's ownership checker. It is separate from
the platform's capability checks.

I also checked linear values separately under this manifest. I declared a
`Ticket` with a `Drop` implementation and `(impl Linear Ticket)`. The checker
accepted `(destroy ticket)` and refused to let the same ticket go out of
scope implicitly. The 11 ports use ordinary owners and borrows. A capability
such as `Stdout` can be used more than once.

This comparison covers the current `safe-cli` contract. It has no command
execution, terminal raw mode, HTTP client or web server. That leaves
[Commands][commands], [Snake][snake], [ErrorHandlingRealWorld][real] and
[HelloWeb][web] outside the score. The separate plain Coil TUI and HTTP
platforms do not run this memory-safety checker.

## Reproduce

Run from the `coil-experiments` root with Git, Python 3.10+, Coil and
[Roc 0.1.0](https://github.com/roc-lang/roc/releases/tag/0.1.0). The harness
fetches the two pinned source revisions into a temporary directory. Roc and
Coil resolve the dependencies in their normal caches. A changed exit status,
difference in unexpected fields, compilation failure or missing checker
diagnostic fails the run.

```sh
python3 scripts/compare-roc-platforms.py --roc /path/to/roc --json /tmp/roc-comparison.json
```

To try a single safe Coil application without Roc, run the following.

```sh
cd examples/platforms/roc-compare
coil build --release src/sum.coil -o /tmp/safe-sum
printf '42\n12\n45\n102\n-23\n' | /tmp/safe-sum
coil check src/first_line.coil --lint-param platform.deny=read-files
```

The last command should fail. Run the round trip only in a scratch directory,
since it creates or replaces `out.txt`.

Measured December 12, 2026 on macOS arm64 with `roc build --opt=speed` and
`coil build --release`. The [published examples](https://www.roc-lang.org/examples/)
use [roc-lang/examples at 0e48617][examples]. Four more programs come from
[roc-lang/basic-cli at 5838246][cli]. The platform URLs select basic-cli 0.28.1
where applicable. Coil was `1cef33996ec2`. The [safe platform manifest](../../../src/experiments/safe-platforms/Coil.toml)
pins [safe-coil at fcb79f9](https://github.com/jimmyhmiller/safe-coil/commit/fcb79f92c31888ace4cf6e2f91e4ac99a3b25005).

[examples]: https://github.com/roc-lang/examples/tree/0e4861707807274b2772ff37128f0fa87a78a5cb/examples
[cli]: https://github.com/roc-lang/basic-cli/tree/5838246e64074af9ecba1e9e0b749cd914cce57f/examples
[hello]: https://github.com/roc-lang/examples/blob/0e4861707807274b2772ff37128f0fa87a78a5cb/examples/HelloWorld/main.roc
[args]: https://github.com/roc-lang/examples/blob/0e4861707807274b2772ff37128f0fa87a78a5cb/examples/CommandLineArgs/main.roc
[fizz]: https://github.com/roc-lang/examples/blob/0e4861707807274b2772ff37128f0fa87a78a5cb/examples/FizzBuzz/main.roc
[least]: https://github.com/roc-lang/examples/blob/0e4861707807274b2772ff37128f0fa87a78a5cb/examples/LeastSquares/main.roc
[sum]: https://github.com/roc-lang/examples/blob/0e4861707807274b2772ff37128f0fa87a78a5cb/examples/LoopEffect/main.roc
[first]: https://github.com/roc-lang/examples/blob/0e4861707807274b2772ff37128f0fa87a78a5cb/examples/CommandLineArgsFile/main.roc
[streams]: https://github.com/roc-lang/examples/blob/0e4861707807274b2772ff37128f0fa87a78a5cb/examples/Streams/main.roc
[commands]: https://github.com/roc-lang/examples/blob/0e4861707807274b2772ff37128f0fa87a78a5cb/examples/Commands/main.roc
[snake]: https://github.com/roc-lang/examples/blob/0e4861707807274b2772ff37128f0fa87a78a5cb/examples/Snake/main.roc
[real]: https://github.com/roc-lang/examples/blob/0e4861707807274b2772ff37128f0fa87a78a5cb/examples/ErrorHandlingRealWorld/main.roc
[web]: https://github.com/roc-lang/examples/blob/0e4861707807274b2772ff37128f0fa87a78a5cb/examples/HelloWeb/main.roc
[greet]: https://github.com/roc-lang/basic-cli/blob/5838246e64074af9ecba1e9e0b749cd914cce57f/examples/hello.roc
[basic]: https://github.com/roc-lang/basic-cli/blob/5838246e64074af9ecba1e9e0b749cd914cce57f/examples/stdin-basic.roc
[pipe]: https://github.com/roc-lang/basic-cli/blob/5838246e64074af9ecba1e9e0b749cd914cce57f/examples/stdin-pipe.roc
[write]: https://github.com/roc-lang/basic-cli/blob/5838246e64074af9ecba1e9e0b749cd914cce57f/examples/file-read-write.roc
