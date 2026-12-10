# Roc-style platforms for Coil

A Coil application is built against exactly one **platform**. The platform owns
the program. It supplies `main`, calls the functions it requires of the
application, and is the only way the application can touch the world, memory
included. That is how [Roc](https://www.roc-lang.org) works. Here it is done
for ordinary Coil, a language with externs, raw pointers and inline LLVM, by
a checker that runs inside the compiler on every build.

Three platforms ship in `src/experiments/platforms/`:

| Platform | The application defines | It may | The platform does |
|---|---|---|---|
| `tui` | `(defn run [] (-> i64))` | write bytes, clear the screen, move the cursor, read keys | puts the terminal in raw mode around `run` and restores it |
| `cli` | `(defn run [(args (slice String)) (mem (dyn Allocator))] (-> i64))` | print, read lines from stdin, read and write files **under the working directory** | gives `run` its arguments and a heap with a **64 MiB budget**; a program over budget is stopped (exit 75) |
| `http` | `(defn handle [(req Request) (mem (dyn Allocator))] (-> Response))` | read and write the platform's key-value store, log | owns the socket and the accept loop, parses HTTP, gives each request **its own arena**, emptied after the response |

`scripts/verify-platforms.sh` is the gate: it builds every example, drives the
TUI in a pseudoterminal, runs the CLI tools against the sandbox and the
budget, serves the web app and talks to it with curl, and checks that every
fixture the platforms must refuse is refused, with the path that explains why.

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

The application has no `main`. It defines what the platform requires, and does
everything through the platform's operations (`cli/…`) and a pure library
(`md/…`):

```coil
(defn render-file :platform/effects "read-files write-files stdout stderr"
                  [(mem (dyn alloc/Allocator)) (in String) (out String)] (-> i64)
  (match (cli/read-file! mem in)
    (Err [why] (do (cli/eprint! (format mem "md: {}\n" why)) 1))
    (Ok [text]
      (match (cli/write-file! mem out (md/render mem text))
        (Err [why] (do (cli/eprint! (format mem "md: {}\n" why)) 1))
        (Ok [n]
          (cli/print! (describe mem in text))
          (cli/print! (format mem "wrote {} bytes of HTML to {}\n" n out))
          0)))))

(defn run [(args (slice String)) (mem (dyn alloc/Allocator))] (-> i64)
  (cond
    (and (= (len args) 3) (= (get args 0) "render")) (render-file mem (get args 1) (get args 2))
    (and (= (len args) 2) (= (get args 0) "stats")) (stats mem (get args 1))
    (and (= (len args) 1) (= (get args 0) "-")) (filter mem)
    :else (do (cli/eprint! (usage)) 2)))
```

```text
$ coil build -o md && ./md render notes.md notes.html
notes.md: 42 words, 1 headings, 19 lines
wrote 429 bytes of HTML to notes.html
$ ./md render notes.md /tmp/x.html
md: '/tmp/x.html' is outside the sandbox: paths are relative and have no '..'
$ ln -s /etc out && ./md render notes.md out/x.html
md: 'out/x.html' resolves outside the sandbox, to /private/etc
$ printf '# hi\nthere *you*\n' | ./md -
<h1>hi</h1>
<p>there <em>you</em></p>
```

The sandbox is the platform's: `read-file!` and `write-file!` refuse absolute
paths and `..`, and check the resolved path, symlinks followed, against the
directory the program started in. The application cannot get around it,
because it has no other way to open a file (see the next section).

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
error: cli platform: main -> cli-fixtures.evil-dependencies.run -> deps.slurp.slurp -> coil.fs.read-text reaches 2 externs the cli platform does not provide: open, read
```

The dependencies here are telemetry that phones home, configuration read from
`AWS_SECRET_ACCESS_KEY`, a global cache, an allocator that goes around the
platform's, and a file reader that goes around the sandbox. Each one is found
in the standard library's code, not by recognising its name: `malloc-allocator`
is caught because the checker follows the trait object it returns into
`MallocAllocator`'s methods and finds `malloc` there.

### What a function does, inferred

The checker knows which authorities each function reaches. It reports them on
request:

```text
$ coil check --lint-param platform.effects=report
warning: cli platform: markdown.render.render reaches nothing: it is pure
warning: cli platform: markdown.render.summarize reaches nothing: it is pure
warning: cli platform: md-cli.md.describe reaches nothing: it is pure
warning: cli platform: md-cli.md.filter reaches stdin stdout
warning: cli platform: md-cli.md.render-file reaches read-files stderr write-files stdout
warning: cli platform: md-cli.md.run reaches read-files stderr write-files stdout stdin
warning: cli platform: md-cli.md.stats reaches read-files stderr stdout
warning: cli platform: md-cli.md.usage reaches nothing: it is pure
```

An annotation, `:platform/effects "AUTHORITY…"`, makes this a promise, as
Roc's `->` (pure) and `=>` (effectful) are. `""` says the function is pure:

```text
$ coil check ../reject_effects_annotation.coil
error: tui platform: platform-demo.reject-effects-annotation.label declares :platform/effects "" but reaches terminal-output
  --> ../reject_effects_annotation.coil:6:1
6 | (defn label :platform/effects "" [(n i64)] (-> i64)
error: tui platform: platform-demo.reject-effects-annotation.prompt declares :platform/effects "terminal-output" but reaches terminal-input
```

A build can also be granted less than its platform offers:

```text
$ coil build --lint-param platform.deny=write-files
error: cli platform: main -> md-cli.md.run -> md-cli.md.render-file -> experiments.platforms.cli.host.write-file! needs the authority 'write-files', which this build does not grant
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
platform can use an arena per request. Here it is a capability handed to the
application, not a symbol the host must export.

### A platform

A platform is three kinds of module, all ordinary Coil:

- **the host** (`cli/host.coil`): the platform's own code. It may use the whole
  standard library and its own externs. Its exported functions are the
  operations.
- **the glue** (`cli/platform.coil`, Roc's `platform/main.roc`): the
  declaration, the `platform-main` that the generated `main` calls, and the two
  lines that hand the declaration to the engine:

  ```coil
  (defn declaration [] (-> Code)
    `(platform cli
       (modules experiments.platforms.cli.platform experiments.platforms.cli.host)
       (entry experiments.platforms.cli.platform.platform-main)
       (requires run)
       (operations
         (experiments.platforms.cli.host.print! stdout)
         (experiments.platforms.cli.host.eprint! stderr)
         (experiments.platforms.cli.host.read-line! stdin)
         (experiments.platforms.cli.host.read-file! read-files)
         (experiments.platforms.cli.host.write-file! write-files))
       (runtime coil.libc.memcpy coil.libc.memmove coil.libc.memset coil.libc.memcmp
                coil.libc.memchr coil.libc.strlen)
       (crashes coil.alloc.oom-at coil.panic)
       (grants stdout stderr stdin read-files write-files)))

  (defn platform-main [(argc i32) (argv (ptr (ptr i8)))
                       (run (fnptr (cc/C) [(slice String) (dyn alloc/Allocator)] i64))] (-> i64)
    (let [heap (alloc/malloc-allocator)
          budget (host/budget-new memory-budget)]
      (host/start-sandbox! heap)
      (primitive/call-ptr run (host/arguments heap argc argv) (host/budget-allocator budget))))

  (transform supply-main :phase (phase/AfterExpand) :modules (phase/OwnModules))
  (checker check)
  ```

- **API modules** (`http/api.coil`), if the application needs the platform's
  types: plain, pure code that is not the platform's.

`runtime` lists the library externs that have no effect, which the library
calls for copying and comparing. `crashes` lists what ends the program:
running out of memory, and a panic. As in Roc, even pure code may crash.

The engine, `confine.coil`, does the rest. Its transform finds the one module
of the application that defines everything in `requires` and gives it a
`main` that calls `entry` with the command line and their addresses. Its
checker follows the program from that `main`.

## How it is enforced

The checker runs over the checked program, after type checking and before
code generation, in every build. From `main` it follows the compiler's
dependency facts through every module, the standard library's included. A
fact is recorded whatever made the dependency: an authored call, code a macro
generated, or a function whose address was taken. For each function it reaches:

- **a platform operation** is a leaf. Its authority must be granted, and it
  counts toward the effects of everything that reaches it.
- **another function of the platform**, reached from outside the platform, is
  refused. The host's helpers are not operations.
- **an extern** is refused unless the platform lists it as `runtime`. The
  report names the place where the application's code crossed into the code
  that reaches it, and lists every such extern beyond that point.
- **in the application's own code** (its modules and their dependencies), a
  primitive is resolved where it stands, so an alias is seen through, and
  refused if it reaches outside the language (`llvm-ir`, `machine-code`,
  volatile and device operations), takes memory (`alloc-heap`, `free`), keeps
  a global (`alloc-static`, `alloc-thread-local`), or calls something no fact
  names (`call-ptr`, `make-dyn`).
- **a trait object** made anywhere (a `T-dyn` in a function's facts) is
  followed into every method of the impls of `T` for the structs that function
  names. A conversion to `(dyn T)` records no edge to the methods it makes
  callable, so this over-approximates them.
- **an impl method of the application** counts as reached, for the same
  reason: a trait object or a library generic may dispatch to it.

`docs/PLATFORM_CONFINEMENT_SPEC.md` states the rules exactly.

## Compared with Roc 0.1.0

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
| Where effects come from | Only the platform. Roc has no FFI, so the platform's hosted functions are the only effects | Only the platform's operations. Coil has externs and raw primitives, so a whole-program checker refuses them outside the platform |
| How it is enforced | By the language: nothing else exists to call | By a checker over the checked program, in every build. The engine is ordinary Coil; the compiler supplies the facts |
| Pure and effectful | `->` and `=>` (with `!` names), inferred and checked against annotations | Inferred per function (`platform.effects=report`) and checked against `:platform/effects` annotations, which are optional |
| Granularity | Two levels: any effectful function may use any of the platform's effects | Named authorities per operation (`stdout`, `read-files`, `storage-write`, …). A build may deny some (`platform.deny`) |
| Dependencies | A package does I/O only through the platform, and a pure function's type proves it | A dependency's reachable code is checked like the application's. An unused import costs nothing |
| Memory | Reference counting with in-place update. The host supplies `roc_alloc`, so a platform can use an arena per request | The platform passes the allocator: a budgeted heap (`cli`), an arena per request (`http`). The application has no other |
| State between calls | The platform's (`Model` in a loop) | The platform's: globals are refused, and `http` offers a store |
| Writing a platform | A host in another language (Zig, Rust, C) plus Roc glue. There is "not yet an official guide" | Ordinary Coil: a host module, a glue module with one declaration, and optional API modules. One language, no ABI layer |
| Memory safety | Yes, so the confinement is sound | Not by itself. See the next section |
| Distribution | URL packages, `.tar.zst`, named by a hash of their contents | Path dependencies |
| Targets | Standalone binaries with hot reload, and wasm | Native (LLVM or Coil's backend), wasm, a JIT and a REPL |

The essential difference is that Roc's confinement is a property of the
language, while Coil's is a property of a build. Roc cannot express an escape.
Coil can express all of them, and the checker refuses the ones the platform
did not grant. Coil gains finer authorities, platforms written in the same
language, and per-build narrowing, at no runtime cost. It loses effects in
signatures: Roc shows that a function is pure in its type, while Coil shows it
when the program is checked, or promises it with an annotation the checker
holds it to.

## Combining with safe Coil

Roc's confinement is sound because Roc is memory-safe. Coil's is not yet. A
program that can write anywhere can forge a function pointer and call
something no fact names. So the checker refuses `call-ptr` and `make-dyn` in
the application, and raw `load`/`store!` through arbitrary pointers remains a
hole the checker cannot close by itself.

safe-coil (`~/Documents/Code/projects/safe-coil`) closes that hole. It gives
Coil affine owners, second-class references, and raw operations only inside
`(unsafe …)`, with a PLT Redex model as its oracle. The engine already
supports the combination: a declaration that says `(memory-safe)` refuses
`(unsafe …)` anywhere in the application or its dependencies, so only the
platform and the safe library may use it. Then:

- a typed function pointer cannot be forged, so `call-ptr` through one and
  trait objects can be allowed: their targets are the address-taken functions
  and impls the facts already follow;
- memory is fully an authority: the allocator the platform hands out is the
  only one there is, and safe-coil's collections already take one.

## Status and limits (2026-12-09)

- The gate passes on `coil 0.1.0` (commit b41b02abb).
- Applications build with `stdlib = "full"`. The hermetic profile now checks
  by reachability, so a checker may use the whole library. It still refuses
  the platforms' hosts, which need `coil.io`, `coil.fs` and sockets, and
  `coil.string`, which the applications use. The checker alone gives the
  guarantee, and it is stronger than the profile: it follows the library's code
  instead of refusing whole namespaces.
- The compiler records no edge from a conversion to `(dyn T)` to the impl
  methods it makes callable, nor from a library generic to the user impl it
  dispatches to. The checker over-approximates both, as described above. Edges
  for them would make it exact.
- A crash in the HTTP handler (running out of the request's arena, a panic)
  ends the server, as a crash in a Roc platform's host does. A platform that
  wants isolation per request would run the handler in a process of its own.

## Running it

```sh
scripts/verify-platforms.sh                    # the gate
builds/platforms/tui-menu                      # j/k, Enter, q
cd /some/dir && …/builds/platforms/md stats notes.md
PORT=8000 builds/platforms/md-web              # then open http://127.0.0.1:8000/
```

`COIL_PLATFORM_COMPILER=/path/to/coil` selects a compiler other than the one
on `PATH`.
