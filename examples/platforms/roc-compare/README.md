# Roc examples on safe Coil

I built 11 upstream Roc programs unchanged and wrote the corresponding programs
against [safe-cli](../../../src/experiments/safe-platforms/src/cli.coil).
**All 11 produced identical stdout, stderr and exit status on their ordinary
sample runs.** Ten also left the same files behind. Roc deleted `out.txt` after
reading it back. The Coil program could write it and read it, but its platform
offers no delete operation.

The most useful next change would be a **buffered reader with separate results
for a line, end of input, and an error**. It would let a program finish after
one line of a large file and distinguish malformed text on stdin from EOF.

## Two examples that expose the difference

### Read just the first line

[Roc](https://www.roc-lang.org/examples/CommandLineArgsFile/README) opens a
reader and requests a line.

```roc
reader = File.open_reader!(Path.from_os_str(first_arg)) ? |err| FileReadFailed(first_arg, err)
file_first_line_str = reader.read_line!() ? |err| FileReadFailed(first_arg, err)
```

[Safe Coil](src/first_line.coil) receives a `ReadFiles` value and borrows a
memory lease. The only read operation returns the entire UTF-8 file. A
[small cursor](src/lines.coil) then walks that text.

```coil
(defn first-line! [(files cli/ReadFiles) (mem (ref Lease)) (path (ref (StrIn Lease)))]
  (-> (Result (StrIn Lease) (StrIn Lease)))
  (try (let [text (try! (ReadFile::read! files mem path))
             (mut lines) (Lines :text text :at 0)]
         (match (next-line! (mut lines) mem)
           (Some [line] (Ok line))
           (None [] (Err (StrIn::from-in [Lease] (clone mem) "EndOfInput")))))))
```

Both printed the opening line of the bundled poem. On a 65 MiB file starting
with `one` and `two` on separate lines, Roc printed `one` and exited 0. The
Coil program asked for 68,157,440 bytes and hit its 64 MiB allocation budget
(exit 75). A third line containing invalid UTF-8 also made Coil fail before
printing the first line. Roc never needed to decode that third line.

The same difference affects [Streams](https://www.roc-lang.org/examples/Streams/README).
The [Coil port](src/streams.coil) preserves the order of the effects and stops
preparing values after two. The file still has to fit in memory. A bigger
budget would leave the decoding difference in place.

### Sum numbers from stdin

[LoopEffect](https://www.roc-lang.org/examples/LoopEffect/README) and
[sum.coil](src/sum.coil) both printed `Sum: 178` for the published input. Both
accepted the smallest and largest signed 64-bit values and rejected numbers
just beyond them. Roc has `I64.from_str`. For the platform's `StrIn Lease` I
wrote a [checked parser](src/integer.coil) that also accepts signs, binary,
octal, hexadecimal and separators. The port checks addition explicitly.

Try the three lines `1`, the single invalid byte `0xff`, and `3`. Roc reported
the decoding error and exited 1. **Safe Coil printed `Sum: 1` and exited 0.**
The [CLI host](../../../src/experiments/platforms/cli/host.coil) maps every
`coil.io/read-line` error to `None`, the same value as EOF. The safe interface
returns `Option`, so the application cannot recover the error. The existing
[safe word counter](../safe-wc/src/wc.coil) also reports a partial result.
With Windows line endings, the CLI host strips only LF, leaving CR in the
number. Roc removes both.

## What matched

The [comparison harness](../../../scripts/compare-roc-platforms.py) ran each
pair in fresh directories and compared stdout and stderr byte for byte, exit
status and created files. It used the upstream examples' own data and added
failure cases. Several programs test the same platform features, so these counts apply
only to the selected inputs.

| Roc source | Safe Coil port | Exact cases | Roc lines | Coil entry lines | What the cases exercise |
|---|---|---:|---:|---:|---|
| [HelloWorld][hello] | [hello](src/hello.coil) | 1/1 | 7 | 9 | Standard output |
| [CommandLineArgs][args] | [args](src/args.coil) | 6/6 | 17 | 26 | No arguments, Unicode, quoting and extra arguments |
| [FizzBuzz][fizz] | [fizz_buzz](src/fizz_buzz.coil) | 1/1 | 27 | 20 | Full sequence of 100 values |
| [LeastSquares][least] | [least_squares](src/least_squares.coil) | 1/1 | 20 | 17 | Search to 501 |
| [hello.roc][greet] | [greet](src/greet.coil) | 4/4 | 16 | 13 | Default and explicit names |
| [stdin-basic.roc][basic] | [prompt](src/prompt.coil) | 6/7 | 23 | 20 | Two prompts, absent and empty input |
| [stdin-pipe.roc][pipe] | [number_lines](src/number_lines.coil) | 5/7 | 23 | 16 | Blank lines, final line without LF, bad UTF-8 |
| [LoopEffect][sum] | [sum](src/sum.coil) | 11/14 | 39 | 27 | Signed parsing, EOF, invalid input and overflow |
| [CommandLineArgsFile][first] | [first_line](src/first_line.coil) | 5/11 | 28 | 26 | First line, read failures, path policy and size |
| [Streams][streams] | [streams](src/streams.coil) | 6/11 | 53 | 32 | Effect order, first two lines and the unread suffix |
| [file-read-write.roc][write] | [round_trip](src/round_trip.coil) | 0/1 | 15 | 19 | File contents and cleanup |
| **Total** | | **46/64** | **268** | **225** | |

Of the 18 cases with differences, six had the same exit status, stdout and
files, with different error text on stderr. The other 12 break down as follows.

| Difference | Cases | Why |
|---|---:|---|
| CRLF on stdin | 3 | The carriage return survives in Coil |
| Invalid UTF-8 on stdin | 2 | The CLI host returns end of input |
| Invalid text beyond requested lines | 2 | The CLI host validates the whole file |
| 65 MiB file | 2 | The file exceeds the memory lease's budget |
| Reading `../note.txt` | 2 | Intentional policy. Coil keeps reads under the working directory. Roc basic-cli permitted the test file |
| Cleanup | 1 | Write access does not include deletion |

**Source cost.** The entry files reuse [formatting](src/output.coil) (11 lines),
the [line cursor](src/lines.coil) (19), and the [integer parser](src/integer.coil)
(48). Counting each once gives **303 Coil lines versus 268 Roc lines**, plus ten
lines of shared [Coil.toml](Coil.toml). Counts include imports, declarations
and application headers. They exclude blank lines, full-line comments and
Roc's single-line `expect` tests. The runner also executes those nine tests.
The ports preserve Roc usage hints to make the output comparable. Some use
ordinary loops where Roc uses iterators. The line counts also reflect what the
interfaces expose. For example, safe-cli does not let the app handle print
errors. Fewer lines can mean less error handling.

**Native binaries.** On this Mac the safe Coil executables occupied 52.8–70.4 KiB
each. The four Roc echo executables occupied about 66 KiB each, and the seven Roc
basic-cli executables about 2.2 MiB each. These are unmodified compiler outputs
from different hosts with different features. They measure file size only.

## Platform and ownership checks

A Roc helper annotated `Str -> {}` that called `echo!` failed with the inferred
type `Str => {}`. In the Coil code, `first-line!` takes a read capability and
`sum!` takes stdin. The application entry receives all five available
capabilities in `Io`. It can pass just the one a helper needs.

I checked that denying `read-files` lets Hello World compile and rejects the
reader at `ReadFile::read!`. Denying `stdout`, `stdin` and `write-files` also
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
where applicable. Coil was `1cef33996ec2`, the platforms were from `c258911`,
and [the safe platform manifest](../../../src/experiments/safe-platforms/Coil.toml)
pins `safe-coil` at `0c7ce3b`.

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
