# Platform confinement: the rules

The contract that `src/experiments/platforms/confine.coil` implements. The
tour, the examples and the comparison with Roc are in
`ROC_PLATFORMS_FOR_COIL.md`.

## Premise

The application language is Coil, unrestricted: functions, recursion, structs,
sums, matching, macros, generics, traits, imports. Dependencies are ordinary
Coil packages. Nothing here is a second parser or a subset language. A
platform adds a check to the normal compiler:

```text
source -> expansion -> the platform's transform (supplies main)
       -> resolution and type checking
       -> the platform's checker over the checked whole program
       -> monomorphization and code generation
```

## The declaration

```text
(platform NAME
  (modules MODULE…)              the platform's own modules: trusted
  (entry QUALIFIED-FN)           what the generated main calls
  (requires FN…)                 what the application must define
  (operations (QUALIFIED-FN AUTHORITY)…)
  (grants AUTHORITY…)            what a build may use
  (runtime QUALIFIED-EXTERN…)    library externs that are not effects
  (crashes NAME…)                library functions or modules that end the program
  (memory-safe))                 optional: the application is safe Coil
```

## main

The transform finds the one module of the application, other than the
platform's, that defines every name in `requires`. It appends:

```coil
(defn* main [(argc i32) (argv (ptr (ptr i8)))] (-> i64)
  (ENTRY argc argv (primitive/fnptr-of REQUIRED)…))
```

The two names are given that module's syntax context, so `main` is the
program's and `ENTRY` resolves through the module's import of the glue. It is
an error for the application to define some but not all of `requires`, for no
module to define them, or for the application to define `main` itself.

## The guarantee

Let `R` be the set of definitions reachable from `main` along the compiler's
dependency facts (`code-dependencies`), together with the edges described
below. A build succeeds only if, for every `d` in `R`, reached from `c`:

1. `d` is an operation: its authority is in `grants`, minus whatever
   `--lint-param platform.deny="A…"` names. `d` is a leaf: the walk does not
   enter the platform.
2. `d` is the entry: `c` is `main`.
3. `d` is another function of the platform's modules: `c` is too.
4. `d` is in `crashes`, by name or by module: a leaf. A crash is not an effect.
5. `d` is an extern: it is in `runtime`.
6. Otherwise `d` is a function of the library or of the application, and the
   walk continues through its facts, with these added edges:
   - each call in an application function's expanded body, resolved by
     `code-decl`. This reaches impl methods, which have no facts of their
     own, under their compiled names (`TRAIT$OWNER$M`, `inherent$OWNER$M`);
   - where a function's facts name a trait object struct `T-dyn` and a struct
     `S`, every method of `S`'s impl of `T` (found by `module-impls`);
   - every impl method of the application, as a root.

   A library function with no facts is refused, since the walk cannot see
   into it.

In addition, no reachable function of the application uses one of these
primitives, resolved where it stands, so an alias counts as the primitive:

| Primitives | Why |
|---|---|
| `llvm-ir` `machine-code` `linker-address` `volatile-load` `volatile-store!` `alias-load` `alias-store!` `fence!` `write-register!` `csr-read` `csr-write!` `wfi!` `mret!` | reaches outside the language |
| `call-ptr` `make-dyn` | makes a call no dependency fact names |
| `alloc-heap` `free` | takes memory the platform did not give |
| `alloc-static` `alloc-thread-local` | keeps state in a global |

Under `(memory-safe)`, no reachable function of the application depends on
the macro `safe.core.unsafe`.

The guarantee is about reachability, not imports. Importing a module is not
an effect, and an unused function of an imported module does not affect the
build.

## Effects

The effects of `d` are the authorities of the operations reachable from `d`
without passing through another operation: the least fixed point over the
edges above. With `--lint-param platform.effects=report`, each application
function's effects are reported as a warning. A function annotated
`:platform/effects "A…"` whose effects are not a subset of `A…` is refused.
`""` declares a pure function.

## Reports

Every refusal is prefixed `NAME platform:`. It gives the path from `main` and
is located at the call that crossed the line: in the application's code where
there is one, otherwise at the definition, otherwise at the declaration.
Externs outside `runtime` are grouped by the first function on their path that
is not the application's (the crossing), and reported once for each crossing
with every such extern beyond it.

## What it rests on

- **The compiler's facts are complete for direct dependencies**: calls,
  macro-generated code, and taken addresses. Trait-object dispatch and library
  generics dispatching to a user impl are not facts. The added edges above
  over-approximate them.
- **The application cannot forge a call.** Without `call-ptr` and `make-dyn`
  this holds unless memory is corrupted: plain Coil can write through any
  pointer, and a corrupted return address or vtable calls what no fact names.
  `(memory-safe)` with safe-coil's checker closes this; without it the
  guarantee holds for programs that do not corrupt memory.
- **The platform is trusted.** Its modules are not checked, and its
  operations are the boundary.
