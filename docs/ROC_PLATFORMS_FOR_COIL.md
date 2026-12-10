# Roc-style platforms for Coil applications

## Status (2026-12-09)

Revived on the rewritten compiler (`coil 0.1.0`, commit 720ca7daf).
`scripts/verify-full-coil-platform.sh` passes: the TUI application builds and
runs in raw mode under a pseudoterminal, all ten adversarial fixtures are
refused with the exact diagnostic, the binary's undefined symbols and
libraries match the platform's allowlist, and the certificate verifies (and a
tampered one does not).

What changed in the revival:

- The vendored ten-module "replacement core" (`src/experiments/platforms/core`,
  selected by `stdlib = false`) is gone. It was a stale copy of the old
  library and could not compile once `defn` became a library macro. Coil now
  has the mechanism built in: `[language] stdlib = "hermetic"` admits only the
  library's environment-free namespaces.
- The checker was rewritten (`src/experiments/platforms/confine.coil`). It no
  longer walks source forms by hand and guesses names. It follows the
  compiler's dependency facts (`code-dependencies`), which include code that
  macros generated and functions whose address is taken. It resolves every
  call head where it stands (`resolve-at`), so an alias of an unsafe primitive
  is seen through.
- The policy is data: `full/policy.coil` declares the platform's operations,
  the authority each one needs, and the grants.
- New refusals: an aliased unsafe primitive, heap allocation by the
  application, a function whose address is taken and that reaches an extern,
  and a trait-object impl method using an unsafe primitive.

**One thing is still open.** The application is built with
`stdlib = "full"`, not `"hermetic"`, because the hermetic profile refuses
library imports in *every* non-library module, including the policy checker,
which runs only inside the compiler. That has been reported to the coil
session, which is deciding the rule: either exempt the metaprograms' import
closure, or check by reachability. Until then, the sealed-universe layer is
missing, and the checker alone gives the guarantee. Under the full library the
checker already refuses everything the library would reach outside the
platform: `(os/errno)` is refused at `coil.libc.dlsym`. When the profile
switches, `reject_unavailable_stdlib` is refused at the import instead; the
script picks the expectation from `Coil.toml`.

## The model

The application is ordinary Coil. Exactly one platform, an ordinary Coil
module, owns every effect. The platform's public operations are the only way
out of the program:

```text
application ──ordinary calls/imports──> dependency modules ──> library
      │                                        │
      └──────── resolved calls ───────> platform operations (granted authority)
                                               │
                                               └── private externs (the host)
```

`confine` starts at `main` and follows every dependency fact, across all
modules, the library's included:

- a platform operation is a leaf, and its authority must be granted;
- anything else of the platform's, reached from outside it, is refused;
- an extern anywhere else is refused, with the path that reached it:
  `main -> middle.indirectly-escape -> bad.escape -> bad.puts`;
- in the program's own modules, a reachable function's expanded body must
  not use an unsafe primitive (`llvm-ir`, `machine-code`, `linker-address`,
  `call-ptr`, `make-dyn`, `alloc-heap`, `free`, the device and volatile
  operations), whatever it is spelled.

Importing a module is not an effect: `allow_unused_effectful_import` imports
a module with an extern it never reaches and is accepted.

```toml
[language]
stdlib = "full"          # "hermetic" once metaprograms may import the library

[dependencies]
tui-platform = { path = "../../../../src/experiments/platforms" }

[metaprograms]
use = ["experiments.platforms.full.policy"]
```

Where the compiler's facts are not yet enough, the checker refuses rather
than guesses. Each of these is reported to the coil session:

1. A conversion to `(dyn Trait)` records no edge to the impl methods it puts
   in the vtable. Nor does a library generic that dispatches to a user's impl.
   So every impl method of the program's own modules counts as reached.
2. Unsafe primitives are not dependency facts, so the expanded bodies are
   walked for them.
3. A call through a pointer could go anywhere, so `call-ptr` is refused in
   application code. Taking a function's address is a fact, and what it
   reaches is checked.

## Compared with Roc 0.1.0

Roc released 0.1.0 on 2026-11-30, its first numbered release, after a
rewrite of the compiler in Zig. Facts below are from the
[announcement](https://rtfeldman.com/roc-0.1.0) and the language reference
([platforms](https://www.roc-lang.org/docs/stable/langref/platforms/),
[functions](https://www.roc-lang.org/docs/stable/langref/functions/),
[packages](https://www.roc-lang.org/docs/stable/langref/packages/),
[expressions](https://www.roc-lang.org/docs/stable/langref/expressions/),
[FAQ](https://www.roc-lang.org/faq)).

| | Roc 0.1 | Coil platforms |
|---|---|---|
| Where effects come from | Only the platform: Roc has no FFI, so the platform's hosted functions are the only effects | Only the platform's operations. Coil has externs and raw primitives, so a whole-program checker refuses them outside the platform |
| How it is enforced | By the language: nothing else exists to call | By a metaprogram over the checked program, per build. The policy is ordinary Coil; the compiler supplies the facts |
| Granularity | Two levels: pure (`->`) or effectful (`=>`, `!` names). Any effectful function may use any of the platform's effects | Named authorities per operation (`terminal-output`, `cursor-control`, …), granted per build. A program can be given a subset of its platform |
| Visible in types | Yes: purity is inferred, and checked against annotations | No: the reachable authority set is computed from `main`. A library function's signature does not say what it reaches |
| Dependencies | A package can do I/O only through what the platform exposes; a pure function's type proves it | A dependency's reachable code is checked like the application's; an unused import costs nothing |
| Writing a platform | A host in another language (Zig, Rust, C) plus Roc glue. There is "not yet an official guide" | An ordinary Coil module with private externs and an export list. One language, no ABI glue |
| Memory | Reference counting (atomic only when the host sees a value) with in-place update at count 1. The host supplies `malloc`/`free`, so a platform can use an arena per request. No cycles | Explicit allocators passed as `(dyn Allocator)`. No RC or GC. Not memory-safe on its own (see below) |
| Distribution | URL packages, `.tar.zst`, named by a hash of their contents | Path dependencies. A certificate hashes the compiler, manifest, policy, platform, application and binary, and audits the binary's symbols |
| Targets | Standalone binaries with hot reload, and wasm | Native (LLVM or Coil's backend), wasm, a JIT and a REPL |

The essential difference: Roc's confinement is a property of the language,
and Coil's is a property of a build. Roc cannot express an escape, while Coil
can express all of them, and a checker refuses the ones the platform did not
grant. Coil gains finer authorities, platforms written in the same language,
and no runtime cost. It loses effects in types: Roc tells you a function is
pure from its signature, and Coil tells you what a program reaches only when
the program is checked.

## Combining with safe Coil

Roc's confinement is sound because Roc is memory-safe. Coil's is not yet. A
program that can write anywhere can also forge a function pointer or a
return address, and then call something no fact names. That is why the
checker refuses `call-ptr` and `make-dyn` outright, and why raw `load`/`store!`
through arbitrary pointers remains the hole the checker cannot close by
itself.

safe-coil (`~/Documents/Code/projects/safe-coil`) closes it. Its model is
Hylo-style: affine owners, second-class references, raw operations only
inside `(unsafe …)`, and a PLT Redex model as its oracle. With both
metaprograms, the build would be:

```toml
[language]
stdlib = "hermetic"

[metaprograms]
use = ["safe.check", "experiments.platforms.full.policy"]
```

with one more rule in the policy: `(unsafe …)` in the application or its
dependencies is refused, and only the platform and the safe library may use
it. Then:

- a typed function pointer cannot be forged, so `call-ptr` through one can be
  allowed (its targets are the address-taken functions the facts already
  follow), and so can trait objects;
- memory becomes an authority like any other. The platform exports the
  allocator (`(heap)`, `(arena)`, a per-request lease), and safe-coil's
  collections already take one: the heap, a lease, or an arena. The
  application cannot allocate any other way, because `alloc-heap` and every
  extern are refused. That is Roc's `roc_alloc` arrangement, as a capability
  the platform hands out rather than a symbol the host must export.

What stands in the way, in order:

1. **Metaprograms under hermetic** (coil session, in progress). Both
   checkers import the library.
2. **A hermetic allocator and collections.** Today `coil.alloc` holds both
   the pure `Allocator` trait and `malloc`/`write`/`abort` externs, and
   `coil.arraylist`, `coil.hashmap` and `coil.string` import it. So a
   hermetic program has no collections or `String`. Measured: with the
   platform handing `ArrayList` its allocator, `push!` still reaches
   `abort` and `write` (the out-of-memory message) and `memcpy`. The
   allocator interface and the collections need a hermetic home, with
   out-of-memory going through `coil.fail`.
3. **safe-coil on the current compiler.** It does not compile now: it
   imports `coil.str`, which became `coil.string`. Its tree also has
   uncommitted edits from 2026-11-29 (the head-to-head benchmark, `check.coil`,
   `str.coil`), which nobody has touched since.
4. **The fact gaps above**, so that impl methods and primitives are followed
   precisely rather than over-approximated.

## Running it

```sh
scripts/verify-full-coil-platform.sh       # all gates, writes the certificate
builds/full-coil-platform/tui-menu         # j/k, Enter, q
```

`COIL_PLATFORM_COMPILER=/path/to/coil` selects a compiler other than the one
on `PATH`.
