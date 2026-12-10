# Platform confinement for ordinary Coil programs

Status: normative contract for the Roc-style platform experiment
(`src/experiments/platforms`). See `ROC_PLATFORMS_FOR_COIL.md` for its state.

## Non-negotiable premise

The application language is Coil. A platform application is an ordinary Coil
module and may use ordinary functions, recursion, structs, sums, pattern
matching, macros, generics, and imports. Dependencies are ordinary Coil modules.

This project does not define a second parser, AST, evaluator, or restricted
surface language. The discarded `.safe` reader experiment is not part of this
design or implementation.

The platform adds a semantic authority policy to the normal Coil compiler:

```text
ordinary Coil source and dependencies
  -> the `[language] stdlib = "hermetic"` profile (pending: see the status)
  -> ordinary macro expansion
  -> ordinary resolution and typechecking
  -> platform authority checker over the checked whole program
  -> ordinary monomorphization and code generation
  -> final artifact audit
```

## Guarantee

Given the entry `main`, a selected platform `P` with operations `O(P)`, each
needing an authority, and a grant set `G`, a build succeeds only if every
definition reachable from `main` through the compiler's dependency facts is:

1. an operation of `P` whose authority is in `G` (a leaf: the platform is not
   read further); or
2. a function of the library or of the program's own modules that is not an
   extern; and, when it is the program's own, whose expanded body uses no
   unsafe primitive.

Everything else is refused: an extern outside `P`, a function of `P` that is
not one of its operations, and an unsafe primitive (`llvm-ir`, `machine-code`,
`linker-address`, `call-ptr`, `make-dyn`, `alloc-heap`, `free`, the volatile,
alias, fence and device operations) in the program's own reachable code.

The guarantee is about reachability, not import spelling. Importing a module is
not an effect. An unused function of an imported module does not contaminate a
program. A dependency edge is followed whatever made it: an authored call, code
a macro generated, or a function whose address was taken.

Under the hermetic profile the loader adds a first boundary: a library
namespace that needs the operating system (`coil.os`, `coil.io`, …) cannot be
imported at all. The checker does not rely on it. Under the full library it
refuses whatever the library would reach outside the platform.

## Platform boundary

The implemented TUI platform is the ordinary Coil module
`experiments.platforms.full.tui`. It exposes these checked operations:

| Function | Authority |
| --- | --- |
| `write-byte` | terminal output |
| `read-key` | terminal input |
| `clear-screen` | screen control |
| `move-cursor` | cursor control |
| `begin-terminal`, `end-terminal` | terminal mode lifecycle |

An explicit `(export …)` publishes only those operations. The module privately
implements them with `putchar`, `getchar`, and
the termios lifecycle needed to enter and restore raw terminal mode.
Application code may call the six platform functions. Calling `putchar` or
`getchar` directly is rejected even though the selected platform internally
uses those symbols.

The platform module and authority checker form part of the trusted computing
base. Application code cannot declare itself to be a platform module; platform
identity is selected by the trusted build configuration.

## Semantic verification algorithm

`experiments.platforms.confine/confine` is called by a platform's checker,
registered with `(checker …)`, so it runs after macro expansion, resolution and
type checking. The platform is a declaration:

```text
(platform MODULE (OPERATION AUTHORITY)… (grants AUTHORITY…))
```

The checker:

1. indexes the expanded `defn*` forms and impl methods of the program's own
   modules (`meta/user-module?`), not the platform's;
2. requires exactly one `main` among them; the compiler records the entry as
   plain `main`;
3. starts a worklist at `main` and at every impl method of the program's own
   modules (no fact yet names the impl methods a trait object or a generic
   dispatches to);
4. for each definition reached: a platform operation consumes its authority,
   which must be granted; another platform function is refused; an extern
   (`definition-kind`) is refused;
5. otherwise, for one of the program's own, resolves each call head where it
   stands (`resolve-at`) and refuses an unsafe primitive, so `(def ir
   primitive/llvm-ir)` is seen through, and follows each call's declaration
   (`code-decl`; a method by its impl function's name, `TRAIT$OWNER$NAME`);
6. follows every `function` in its dependency facts (`code-dependencies`),
   which include functions whose address it takes;
7. refuses a definition of the library the compiler has no facts for; and
8. reports each refusal with the path from `main` that reached it.

## Indirect calls and fail-closed policy

Taking a function's address is a dependency fact, so every function that could
be stored in a pointer is followed. A call through a pointer is safe only if
the pointer cannot be forged. Without memory safety it can, so `call-ptr` and
`make-dyn` are refused in the program's own code. With safe-coil's checker in
the same build, and `(unsafe …)` refused outside the platform and the safe
library, they could be allowed.

Trait objects and generics dispatch to impl methods that no fact names. Every
impl method of the program's own modules is therefore treated as reached. This
over-approximates: an unused impl that uses an unsafe primitive is refused.

## Trusted computing base

The theorem depends on:

- the Coil compiler hashed in the certificate, and its dependency facts;
- `tests/platforms/full/app/Coil.toml`, which selects the library profile and
  the policy;
- `src/experiments/platforms/confine.coil` and `full/policy.coil`;
- `src/experiments/platforms/full/tui.coil`, the platform;
- the library's use of primitives (not its externs, which are checked);
- the verification and certificate scripts;
- the exact final binary symbol and dynamic-library audit; and
- `/usr/lib/libSystem.B.dylib` for the declared terminal symbols.

## Proof artifact

`scripts/verify-full-coil-platform.sh` writes
`builds/full-coil-platform/certificate.txt`. It binds:

- the fact that the application language is ordinary Coil;
- the library profile from the manifest, the manifest's hash, and the checker
  engine's hash;
- the exact compiler executable path and SHA-256 hash;
- selected platform and grants;
- hashes of the checker, platform API, application, and transitive dependency;
- final executable hash;
- exact undefined-symbol set;
- exact dynamic-library set;
- a real pseudoterminal transcript proving single-key raw-mode interaction; and
- the positive and negative verification suite identities.

`scripts/verify-full-coil-platform-certificate.sh` independently recomputes
those hashes and artifact boundaries. The suite also mutates the certificate
and requires independent verification to fail.

## Required acceptance gates

A confinement claim requires all of the following:

- a non-trivial ordinary Coil application builds and runs;
- a PTY test proves `j`/`k` redraw without Enter and raw Enter selects;
- terminal settings are restored on every normal application return;
- an ordinary transitive dependency is followed to granted platform calls;
- an unused import containing unavailable authority is accepted;
- an extern the application declares and calls is refused;
- an extern reached through two dependency edges is refused, with the path;
- an extern reached only through a taken address is refused;
- an unsafe primitive is refused when written, when a macro emits it, and
  when it is called through a `def` alias;
- heap allocation by the application is refused;
- an unsafe primitive in a trait-object impl method is refused;
- direct use of the platform's private extern is refused;
- process authority (`coil.os`) is refused: at the import under the hermetic
  profile, at the extern it reaches under the full library;
- final native symbols exactly equal the platform allowlist;
- final dynamic libraries exactly equal the target allowlist;
- the independent certificate verifier passes;
- certificate tampering fails; and
- there are no skipped or expected-failure substitutions for these gates.

## Current verified application

`tests/platforms/full/tui_menu.coil` is an ordinary Coil TUI task runner. It:

- imports the ordinary platform API;
- imports `platform-demo.tui-text`, an ordinary transitive Coil dependency;
- renders three menu choices;
- maintains selection state as an ordinary function parameter;
- recursively runs an input/render loop;
- wraps `j` and `k` navigation;
- handles Enter and `q`; and
- executes distinct Build, Tests, Exit, and quit render paths.

The final executable contains exactly `_atexit`, `_cfmakeraw`, `_getchar`,
`_putchar`, `_tcgetattr`, and `_tcsetattr` as undefined symbols and links only
`/usr/lib/libSystem.B.dylib`.
