# Roc-style platforms for Coil

A Coil application is built against exactly one **platform**. The platform owns
the program. It supplies `main`, calls the functions it requires of the
application, and is the only way the application can touch the world, memory
included. That is how [Roc](https://www.roc-lang.org) works. Here it is done
for ordinary Coil, a language with externs, raw pointers and inline LLVM, by
a checker that runs inside the compiler on every build. The compiler knows
nothing about platforms: the checker is a metaprogram over the compiler's
general facts about the program, as safe Coil is.

What an application may do is what it is handed. A platform calls it with
**capabilities**: values of types the platform declares, whose methods are the
only way to do what each stands for. Opening a path requires `ReadFiles`.
A helper can take just a reader over one file that someone else opened.

Four platforms ship, in `src/experiments/platforms/` and
`src/experiments/safe-platforms/`:

| Platform | The application defines | Its capabilities | The platform does |
|---|---|---|---|
| `tui` | `(defn run [(io Io)] (-> i64))` | `Terminal` (write bytes, clear, move the cursor), `Keys` | puts the terminal in raw mode around `run` and restores it |
| `cli` | `(defn run [(args (slice String)) (io Io) (mem (dyn Allocator))] (-> i64))` | `Stdout`, `Stderr`, `Stdin`, `ReadFiles` and `WriteFiles` **under the working directory** | gives `run` its arguments and a heap with a **64 MiB budget**; a program over budget is stopped (exit 75) |
| `http` | `(defn handle [(req Request) (io Io) (mem (dyn Allocator))] (-> Response))` | `Store` (the platform's key-value store), `Log` | owns the socket and the accept loop, parses HTTP, gives each request **its own arena**, emptied after the response |
| `safe-cli` | `(defn run [(args (VecIn (StrIn Lease) Lease)) (io Io) (mem Lease)] (-> i64))` | the `cli` platform's, with methods in safe Coil's terms | what `cli` does, for an application in **safe Coil** that may not vouch with `(unsafe …)` |

`scripts/verify-platforms.sh` drives the TUI in a pseudoterminal, runs
the CLI tools against the sandbox and the budget, serves the web app and
talks to it with curl. It also checks the diagnostics for rejected programs.
The [Roc comparison](../examples/platforms/roc-compare/README.md) has a
separate harness that builds both languages' versions of 11 programs.

## A tour

### An application

`examples/platforms/md-cli` is a Markdown-to-HTML tool. Its `Coil.toml` names
the platform. The `[metaprograms] use` line is the whole of the build
integration:

```toml
[package]
name = "md-cli"
entry = "src/md.coil"

[dependencies]
platforms = { path = "../../../src/experiments/platforms" }
markdown = { path = "../markdown" }

[metaprograms]
use = ["experiments.platforms.cli.platform"]
```

The application has no `main`. It defines what the platform requires. It
reaches the world only through the capabilities `run` is handed, and each of
its functions takes only the ones it uses. The conversion is a pure library
(`md/…`), which takes none:

```coil
(defn render-file [(io cli/Io) (mem (dyn alloc/Allocator)) (in String) (out String)] (-> i64)
  (match (cli/ReadFiles::read! (.read-files io) mem in)
    (Err [why] (do (cli/Stderr::print! (.stderr io) (format mem "md: {}\n" why)) 1))
    (Ok [text]
      (match (cli/WriteFiles::write! (.write-files io) mem out (md/render mem text))
        (Err [why] (do (cli/Stderr::print! (.stderr io) (format mem "md: {}\n" why)) 1))
        (Ok [n]
          (cli/Stdout::print! (.stdout io) (describe mem in text))
          (cli/Stdout::print! (.stdout io) (format mem "wrote {} bytes of HTML to {}\n" n out))
          0)))))

(defn stats [(files cli/ReadFiles) (out cli/Stdout) (err cli/Stderr)
             (mem (dyn alloc/Allocator)) (in String)] (-> i64)
  …)

(defn run [(args (slice String)) (io cli/Io) (mem (dyn alloc/Allocator))] (-> i64)
  (cond
    (and (= (len args) 3) (= (get args 0) "render")) (render-file io mem (get args 1) (get args 2))
    (and (= (len args) 2) (= (get args 0) "stats"))
      (stats (.read-files io) (.stdout io) (.stderr io) mem (get args 1))
    (and (= (len args) 1) (= (get args 0) "-")) (filter (.stdin io) (.stdout io) (.stderr io) mem)
    :else (do (cli/Stderr::print! (.stderr io) (usage)) 2)))
```

```text
$ coil build -o md && ./md render notes.md notes.html
notes.md: 42 words, 1 headings, 19 lines
wrote 429 bytes of HTML to notes.html
$ ./md render notes.md /tmp/x.html
md: '/tmp/x.html' is outside the sandbox: paths are relative and have no '..'
$ ln -s /etc out && ./md render notes.md out/x.html
md: 'out/x.html' resolves outside the sandbox
$ printf '# hi\nthere *you*\n' | ./md -
<h1>hi</h1>
<p>there <em>you</em></p>
```

The sandbox is the platform's. `ReadFiles::read!` and `WriteFiles::write!`
refuse absolute paths and `..`, and check the resolved path (symlinks
followed) against the directory the program started in. The application
cannot get around it, because it has no other way to open a file (see the
next section).

### Dependencies that misbehave

`tests/platforms/cli/evil_dependencies.coil` is an application with five
dependencies, each doing something a dependency should not. It type-checks and
would link. The platform refuses it, once per offending call, with the path
from `main` and the call that crosses the line:

```text
$ coil check ../evil_dependencies.coil
error: cli platform: main -> cli-fixtures.evil-dependencies.run -> deps.memo.remember! uses 'coil.primitive.alloc-static', which keeps state in a global; an application's state belongs to its platform
  --> deps/memo.coil:6:14
6 |   (let [cell (primitive/alloc-static i64)]
  |              ^^^^^^^^^^^^^^^^^^^^^^^^^^^^
error: cli platform: main -> cli-fixtures.evil-dependencies.run -> deps.telemetry.record-usage -> coil.socket.TcpConnection::connect reaches 8 externs the cli platform does not provide: close, connect, htons, inet_pton, setsockopt, fcntl, socket, dlsym
  --> deps/telemetry.coil:9:12
9 |     (match (socket/TcpConnection::connect a (mut c) "203.0.113.7" 443)
  |            ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
error: cli platform: main -> cli-fixtures.evil-dependencies.run -> deps.telemetry.record-usage -> coil.socket.TcpConnection::write reaches an extern the cli platform does not provide: send
error: cli platform: main -> cli-fixtures.evil-dependencies.run -> deps.config.theme -> coil.os.get-env reaches an extern the cli platform does not provide: getenv
error: cli platform: main -> cli-fixtures.evil-dependencies.run -> deps.fastbuf.scratch -> coil.alloc.malloc-allocator reaches 3 externs the cli platform does not provide: realloc, malloc, posix_memalign
error: cli platform: main -> cli-fixtures.evil-dependencies.run -> deps.slurp.slurp -> coil.fs.read-text reaches 3 externs the cli platform does not provide: open, lseek, read
```

The dependencies here are telemetry that phones home, configuration read from
`AWS_SECRET_ACCESS_KEY`, a global cache, an allocator that goes around the
platform's, and a file reader that goes around the sandbox. Each one is found
in the standard library's code, not by recognising its name. `malloc-allocator`
is caught because converting the allocator to a trait object puts
`MallocAllocator`'s methods in its vtable. The compiler records that as a
dependency, and those methods call `malloc`.

### Capabilities cannot be made, only handed over

An application that wants an authority it was not given has to make the value.
It cannot. `tests/platforms/cli/forged_capabilities.coil` tries three ways:
constructing a `WriteFiles`, zeroing memory as a `Stdin`, and calling the
glue's own `io`, which builds them all:

```text
$ coil check ../forged_capabilities.coil
error: cli platform: main -> cli-fixtures.forged-capabilities.run -> experiments.platforms.cli.host.io is the platform's own, and not a method of one of its capabilities
error: cli platform: this makes a WriteFiles, a capability: only the platform makes them
error: cli platform: 'coil.primitive.zeroed' makes a Stdin out of memory, and a capability is made only by the platform
```

The initial capability values hold no state. The platform keeps the sandbox
root and store contents. In safe-cli, opening a file creates an owned
capability for that file. Its representation is private to the platform.

Because authority is passed as values, a function's effects are in its
signature, as Roc's `=>` shows them. `markdown.render` takes no capability and
so has no effect. `stats` takes a `ReadFiles`, a `Stdout` and a `Stderr`, and
can do nothing else.

A build can also be granted less than its platform offers. Denying an
authority refuses every use of the capability's methods:

```text
$ coil build --lint-param platform.deny=write-files
error: cli platform: main -> md-cli.md.run -> md-cli.md.render-file -> experiments.platforms.cli.host.WriteFiles::write! needs the authority 'write-files', which this build does not grant
```

### Memory is the platform's

The application has no allocator of its own. `alloc-heap`, `free`,
`malloc-allocator` and `arena-new` are all refused. It uses the
`(dyn Allocator)` the platform passes in. On the CLI platform that is a heap
with a budget:

```text
$ ./over-budget
0 MiB
16 MiB
32 MiB
48 MiB
cli platform: the application asked for 1048576 more bytes, over its memory budget of 67108864 (66061339 in use)
$ echo $?
75
```

On the HTTP platform, it is an arena per request. Nothing the handler allocates
outlives the response, and the handler cannot keep anything in a global, since
`alloc-static` is refused. What a web application wants to remember, it puts in
the platform's store. `examples/platforms/md-web` is a Markdown notepad whose
note and counters live there:

```text
$ PORT=8000 ./md-web &
http platform: listening on http://127.0.0.1:8000/
$ curl -s --data-urlencode 'text=# Saved *note*' localhost:8000/save -o /dev/null -w '%{http_code}\n'
303
$ curl -s localhost:8000/stats
words 3
headings 1
lines 1
saves 1
views 0
# the server's log:
app: saved a note of 3 words, save 1
POST /save -> 303 (0 bytes)
GET /stats -> 200 (43 bytes)
```

This is Roc's arrangement, in which the host supplies `roc_alloc` and a web
platform can use an arena per request. Here the allocator is a value handed to
the application, not a symbol the host must export, so two requests can have
two arenas.

### A platform

A platform is three kinds of module, all ordinary Coil:

- **the host** (`cli/host.coil`): the platform's own code. It may use the whole
  standard library and its own externs. Its capability types' methods do the
  work:

  ```coil
  ;;; Standard output: holding one is the authority to write to it.
  (defstruct Stdout [])

  (impl Stdout
    ;;; Write TEXT.
    (print! [(out Stdout) (text String)] (-> void)
      (io/write-str (io/stdout) text)
      0))
  ```

- **the glue** (`cli/platform.coil`, Roc's `platform/main.roc`): the
  declaration, the `platform-main` that the generated `main` calls, and the two
  lines that hand the declaration to the engine:

  ```coil
  (defn declaration [] (-> Code)
    `(platform cli
       (modules experiments.platforms.cli.platform experiments.platforms.cli.host
                experiments.platforms.confine)
       (entry experiments.platforms.cli.platform.platform-main)
       (requires run)
       (capabilities
         (experiments.platforms.cli.host.Stdout stdout)
         (experiments.platforms.cli.host.Stderr stderr)
         (experiments.platforms.cli.host.Stdin stdin)
         (experiments.platforms.cli.host.ReadFiles read-files)
         (experiments.platforms.cli.host.WriteFiles write-files))
       (runtime coil.libc.memcpy coil.libc.memmove coil.libc.memset coil.libc.memcmp
                coil.libc.memchr coil.libc.strlen)
       (crashes coil.alloc.oom-at coil.panic)))

  (defn platform-main [(argc i32) (argv (ptr (ptr i8)))
                       (run (fnptr (cc/C) [(slice String) host/Io (dyn alloc/Allocator)] i64))] (-> i64)
    (let [heap (alloc/malloc-allocator)
          budget (host/budget-new memory-budget)]
      (host/start-sandbox! heap)
      (primitive/call-ptr run (host/arguments heap argc argv) (host/io) (host/budget-allocator budget))))

  (transform supply-main :phase (phase/AfterExpand) :modules (phase/OwnModules))
  (checker check)
  ```

- **plain modules** (`http/api.coil`), if the application needs the
  platform's types or helpers. These are not trusted: they are checked as the
  application is.

`runtime` lists the library externs that have no effect, which the library
calls for copying and comparing. `crashes` lists what ends the program:
running out of memory, and a panic. As in Roc, even pure code may crash.

The engine, `confine.coil`, does the rest. Its transform finds the one module
of the application that defines everything in `requires`, and gives it a
`main` that calls `entry` with the command line and their addresses. Its
checker follows the program from that `main`.

## How it is enforced

The checker runs over the checked program, after type checking and before
code generation, in every build. From `main` it follows the compiler's
dependency facts through every module, the standard library's included. A
fact is recorded whatever made the dependency:

- an authored call;
- code a macro generated;
- a function whose address was taken;
- an impl method that a conversion to a trait object put in its vtable;
- what a generic reaches through its bounds;
- a drop.

For each definition the checker reaches, one of these applies:

- **A method of a capability, reached from outside the platform**, is a leaf.
  Its authority must not be denied.
- **Any other function of the platform, reached from outside it**, is refused.
  The host's helpers and the glue are not the application's to call. What the
  platform's own code calls is not followed: the platform is trusted.
- **An extern** is refused unless the platform lists it as `runtime`. The
  report names the place where the application's code crossed into the code
  that reaches it, and lists every such extern beyond that point.
- **In the application's own code** (its modules and their dependencies),
  some primitives are refused:
  - those that reach outside the language (`llvm-ir`, `machine-code`,
    volatile and device operations);
  - those that take memory (`alloc-heap`, `free`);
  - those that keep a global (`alloc-static`, `alloc-thread-local`);
  - `call-ptr`, which calls through a pointer the program could have forged.

  Each primitive is a fact of its own, so an alias for one is seen through.

The checker also refuses any form of the application that makes a
capability: a construction of one, or a primitive given its type.

`docs/PLATFORM_CONFINEMENT_SPEC.md` states the rules exactly.

## Compared with Roc 0.1.0

For a direct comparison, see [11 Roc programs on safe Coil](../examples/platforms/roc-compare/README.md).
It pairs the upstream sources with runnable ports and compares the outputs,
exit codes and files left behind across 64 inputs.

Roc released 0.1.0 on 2026-11-30, its first numbered release, after
rewriting its compiler in Zig. The facts below are from the
[announcement](https://rtfeldman.com/roc-0.1.0) and the language reference
([platforms](https://www.roc-lang.org/docs/stable/langref/platforms/),
[functions](https://www.roc-lang.org/docs/stable/langref/functions/),
[packages](https://www.roc-lang.org/docs/stable/langref/packages/),
[FAQ](https://www.roc-lang.org/faq)).

| | Roc 0.1 | Coil platforms |
|---|---|---|
| The platform owns `main` | Yes: the app provides what the platform's `requires` names | Yes: the app defines what `(requires …)` names, and the platform's transform generates `main` |
| Where effects come from | Only the platform. Roc has no FFI, so the platform's hosted functions are the only effects | Only the methods of the capabilities the platform hands over. Coil has externs and raw primitives, so a whole-program checker refuses them outside the platform |
| How it is enforced | By the language: nothing else exists to call | By a checker over the checked program, in every build. The engine is ordinary Coil; the compiler supplies the facts |
| Pure and effectful | `->` and `=>` (with `!` names), inferred and checked against annotations | In the signature: a function does what the capabilities it is given let it, and nothing else |
| Granularity | Two levels: any effectful function may use any of the platform's effects | One authority per capability (`stdout`, `read-files`, `store`, …), and per function: each takes only the ones it uses. A build may deny some (`platform.deny`) |
| Dependencies | A package does I/O only through the platform, and a pure function's type proves it | A dependency's reachable code is checked like the application's. An unused import costs nothing |
| Memory | Reference counting with in-place update. The host supplies `roc_alloc`, so a platform can use an arena per request | The platform passes the allocator: a budgeted heap (`cli`), an arena per request (`http`). The application has no other |
| State between calls | The platform's (`Model` in a loop) | The platform's: globals are refused, and `http` offers a store |
| Writing a platform | A host in another language (Zig, Rust, C) plus Roc glue. There is "not yet an official guide" | Ordinary Coil: a host module with the capability types, a glue module with one declaration, and optional plain modules. One language, no ABI layer |
| Memory safety | Yes, so the confinement is sound | With safe Coil (`safe-cli`), yes. Without it, the confinement holds for a program that does not corrupt memory. See the next section |
| Distribution | URL packages, `.tar.zst`, named by a hash of their contents | Path dependencies |
| Targets | Standalone binaries with hot reload, and wasm | Native (LLVM or Coil's backend), wasm, a JIT and a REPL |

The essential difference is that Roc's confinement is a property of the
language, while Coil's is a property of a build. Roc cannot express an escape.
Coil can express all of them, and the checker refuses the ones the platform
did not grant. Coil gains authorities as values, so they can be finer than
Roc's two levels and can be denied per build, and it writes platforms in the
same language, all at no runtime cost. The price is that an application passes
its capabilities along explicitly. Roc's effectful functions need no argument
to be effectful.

## Safe Coil

Roc's confinement is sound because Roc is memory-safe. Plain Coil is not. A
program that can write anywhere can forge a function pointer and call
something no fact names, and can make a capability out of raw memory by a
route no form of it names. The checker refuses `call-ptr` and the forms that
make a capability, but raw `load` and `store!` through arbitrary pointers is a
hole it cannot close by itself.

safe-coil (`github.com/jimmyhmiller/safe-coil`) closes it. It gives Coil
affine owners, second-class references, and raw operations only inside
`(unsafe …)`, with a PLT Redex model as its oracle. Its rules are a library,
`safe.checking`, which a checker calls on the modules it names. That is how a
platform applies them to its application alone, and not to its own host. The
plain platforms do not use it. `src/experiments/safe-platforms/src/cli.coil` is
the CLI platform for safe Coil. It is a dependency on safe-coil at a pinned
commit, plus a glue module of its own, around the `cli` platform's host:

- **Its checker** runs `confine` on the program, and then safe Coil's rules on
  the application and the safe library. Only the safe library's modules may
  vouch with `(unsafe …)`. An `unsafe` the application's own code wrote is
  refused, whether by hand or by one of its macros. One that a safe-library
  macro wrote around its own code, as `deffn`'s closures are, is the library's.
- **Its capabilities** start with the five CLI grants. `Open::open!` takes
  `ReadFiles` and returns an owned `FileInput`. `Source::read-some!` reads
  from it or from `Stdin`. `Print` writes bytes or strings, and `WriteFile`
  writes a named file. Each operation returns a typed result.
- **Its memory** is a `Lease` on the platform's budgeted heap. It is the only
  allocator the application has. safe Coil's `Vec`, `Str` and `Map` take the
  heap's memory, and so are refused under the platform. `VecIn` and `StrIn`
  take the Lease's.

[Four safe filters](../examples/platforms/SAFE_TOOLS.md) share the same
reader. `cat`, `head` and `wc` borrow blocks of bytes. `grep` uses bounded
binary records. The [Roc comparison](../examples/platforms/roc-compare/README.md)
uses the UTF-8 line interface, including programs that recover after a bad
line and ones that fail immediately.

The first-line helper in the [resource test](../tests/platforms/safe-cli/reader.coil)
receives an already opened file. The reader owns it and closes it on success
and on an early `try!` return.

```coil
(defn first! [(file FileInput) (mem (ref Lease))] (-> (Result i64 ReadError))
  (try (let [(mut r) (Reader::new-in file (clone mem) 7)
             next (try! (Reader::read-line! (mut r) 64))]
         (match next
           (Some [_] (Ok [i64 ReadError] (StrIn::len (Reader::line r))))
           (None [] (Ok [i64 ReadError] 0))))))
```

```text
$ printf abc | builds/platforms/wc
0 1 3 -
$ builds/platforms/wc /etc/passwd
wc: /etc/passwd: path is outside the sandbox
```

The [safe CLI fixtures](../tests/platforms/safe-cli/) check borrowing,
private reader and file state, capability construction, raw heap access
and the restriction on `unsafe`. Representative diagnostics follow.

```text
error: safe: (unsafe …) vouches for code the checker cannot, and this module may not vouch: only the designated library modules may
error: safe-cli platform: main -> safe-cli-fixtures.heap.run -> safe.vec.Vec::len reaches 2 externs the safe-cli platform does not provide: malloc, posix_memalign
error: safe: this is lent exclusively while it is lent
error: safe-cli platform: this makes a Stderr, a capability: only the platform makes them
```

With safe Coil, the application follows raw memory nowhere, vouches for
nothing, and calls through no pointer. So what `confine` reads from the
program is what the program does.

## Status and limits (2026-12-12)

- The gate passes on `coil 0.1.0` (commit 1cef33996ec2).
- Applications build with `stdlib = "full"`. The checker gives the guarantee,
  and it is stronger than the hermetic profile, because it follows the
  library's code instead of refusing whole namespaces.
- At a generic call site the compiler's facts over-approximate. Every method
  of the impl that satisfies each bound, and the drop of every type argument,
  count as reached. A path in a report can therefore name a generic that only
  holds a type: in `Vec::len -> Heap::give`, the free belongs to the `Vec`
  that `len` was called on.
- Only `cli` has a safe-Coil version. The `tui` and `http` platforms' hosts
  would serve one the same way, with a glue module of their own.
- A crash in the HTTP handler (running out of the request's arena, a panic)
  ends the server, as a crash in a Roc platform's host does. A platform that
  wants isolation per request would run the handler in a process of its own.

## Running it

```sh
scripts/verify-platforms.sh                    # the gate
builds/platforms/tui-menu                      # j/k, Enter, q
cd /some/dir && …/builds/platforms/md stats notes.md
cd /some/dir && …/builds/platforms/wc notes.md
PORT=8000 builds/platforms/md-web              # then open http://127.0.0.1:8000/
```

`COIL_PLATFORM_COMPILER=/path/to/coil` selects a compiler other than the one
on `PATH`.
