# Streaming commands in safe Coil

These four commands use the same reader for files and standard input.
The platform gives each application a 64 MiB allocation budget. Each command
can process a file larger than that budget, and `head -n 1` can finish
while the writer still has the pipe open. `cat` forwards available bytes
immediately and `grep` prints a matching line as soon as it arrives.

## Try them

Run from the `coil-experiments` root on macOS. The first command builds the
examples, runs the platform tests and leaves the binaries in `builds/platforms`.

```sh
scripts/verify-platforms.sh
printf 'one\n\n\ntwo\n' | builds/platforms/cat -ns
printf 'one\ntwo\n' | builds/platforms/head -n 1
printf 'abc' | builds/platforms/wc
printf 'ok\nError 17\n' | builds/platforms/grep -in '^error [0-9]'
```

The last two print `0 1 3 -` and `2:Error 17`. To build just one command,
run `(cd examples/platforms/safe-cat && coil build --release -o /tmp/safe-cat)`.

| Command | Supported options | Behavior |
|---|---|---|
| [cat](safe-cat/src/cat.coil) | `-n`, `-b`, `-s` | Copy bytes, optionally number lines or nonempty lines and squeeze consecutive blank lines. Numbering continues across files. |
| [head](safe-head/src/head.coil) | `-n N` or `-c N` | Copy the first N lines or bytes of each input. The default is ten lines. Multiple inputs get headers. |
| [wc](safe-wc/src/wc.coil) | `-l`, `-w`, `-c` | Count LF bytes, words separated by ASCII whitespace and bytes. The default is all three. Standard input has the label `-`. |
| [grep](safe-grep/src/grep.coil) | `-FicnvxqHh`, `-m COUNT`, `-e` | Select LF-delimited records using one pattern. Exit 0 for a match, 1 for no match and 2 on error. |

Omitting file operands reads standard input. Each `-` resumes the same
buffered stream. Use `--` to end option parsing. For `grep`, put `--` or
`-e` directly before a pattern beginning with a dash. The platform accepts
relative paths under the working directory. It rejects absolute paths,
`..` components and symlinks that resolve outside the directory.

The [pattern matcher](safe-grep/src/pattern.coil) operates on bytes, including
NUL and invalid UTF-8. `-i` folds ASCII letters. `-F` searches for a literal
string. The basic expression subset includes `^`, `$`, `.`, `*`, `\+`, `\?`,
brackets, ranges, negation and escaped punctuation. Groups, backreferences,
intervals, named character classes and extended expressions are outside
this subset. Each selected record is printed with a final LF.

## How the same reader serves different programs

[The platform](../../src/experiments/safe-platforms/src/cli.coil) implements
`Source` for `Stdin` and for `FileInput`. Only a caller with `ReadFiles` can
open a path. A helper can borrow a reader over one open file without getting
permission to open another. Dropping the reader closes its file, including on
a return through `try!`. The checker keeps the file handle and reader state
private and rejects keeping a borrowed line live across a refill.

[The shared driver](../../src/experiments/safe-platforms/src/commands.coil)
opens each operand and lends a reader to the command. The command chooses
how much input to consume. A write failure stops the command. An input
failure is reported against its operand and the driver tries the next one.

[The CLI helpers](../../src/experiments/safe-platforms/src/io.coil) use
[safe.reader](https://github.com/jimmyhmiller/safe-coil/blob/fcb79f92c31888ace4cf6e2f91e4ac99a3b25005/src/reader.coil)
with a 64 KiB read buffer and a separate reusable record buffer.

- **Bytes.** `fill!` returns the available count after at most one source
  read. Zero means EOF. Borrow `Reader::buffered` and call `Reader::consume!`
  for just the bytes used. This is how `head` stops early, `cat` preserves
  every byte and `wc` counts an unterminated final word without inventing a newline.
- **Records.** `read-record!` removes LF and preserves every other byte,
  including CR. `grep` accepts up to 8 MiB per record before LF. Longer
  records produce `LineTooLong` after draining that record. The byte-based
  commands have no line length limit.
- **Text.** `read-line!` validates only the requested line and distinguishes
  LF, CRLF and an unterminated final line. `Ok None` means EOF. The borrowed
  contents of a blank line are empty. A malformed line yields `InvalidUtf8`
  with a zero-based byte offset. A caller can resume on the next line.
  A source failure remains an error on subsequent reads. `read-text!`
  collects a complete UTF-8 document only with a caller-supplied byte limit.

To migrate a safe-cli program, create one `reader` for stdin or call
`open-reader!` for a path. Keep the reader between calls. Use `Reader::line`
while the borrow lasts and clone only values that need to survive the next
read. `write!`, `write-bytes!`, `write-file!` and `emit!` return typed results
that propagate with `try!`. See the [Roc comparison](roc-compare/README.md)
for examples that stop at an error and examples that recover.

## Checks and measurements

[The test harness](../../scripts/test-safe-tools.py) compares the supported
behavior with macOS tools in the C locale. It also checks live pipes, closed
stdout, repeated stdin operands, file cleanup under a 32-descriptor limit,
malformed text, the exact record limit and a 65 MiB file. To repeat the
checks and measure peak resident memory on macOS, run the following.

```sh
python3 scripts/test-safe-tools.py builds/platforms --measure
```

Median peak resident memory in KiB across three release runs on macOS arm64
with Coil `1cef33996ec2`, measured with `/usr/bin/time -l` on December 12, 2026.

| Input | cat | wc | head -n 1 | grep -c b |
|---|---:|---:|---:|---:|
| 1 MiB | 1,920 | 1,936 | 1,936 | 1,936 |
| 65 MiB | 1,920 | 1,936 | 1,936 | 1,936 |
| 256 MiB | 1,920 | 1,936 | 1,936 | 1,936 |

Each line was 1,024 bytes. `cat` wrote to `/dev/null` and `head` only needed
the first line. The other commands scanned the entire file. These numbers
describe this workload. The record buffer can grow with the longest line
and the matcher also allocates storage for its pattern.
