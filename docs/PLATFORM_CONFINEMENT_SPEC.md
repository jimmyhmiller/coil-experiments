# Platform confinement: the rules

This is the contract that `src/experiments/platforms/confine.coil` implements,
together with the safe platforms' glue (`src/experiments/safe-platforms`). The
tour, the examples and the comparison with Roc are in
`ROC_PLATFORMS_FOR_COIL.md`.

## Premise

The application language is Coil, or safe Coil: functions, recursion,
structs, sums, matching, macros, generics, traits and imports. Dependencies are
ordinary Coil packages. There is no second parser and no subset language. A
platform adds a check to the normal compiler, and the compiler knows nothing
about platforms. Everything below is ordinary Coil, built as metaprograms on
the compiler's general queries: dependency facts, `code-decl`, `resolve-at`,
`module-definitions` and `code-macro-of`.

```text
source -> expansion -> the platform's transform (supplies main)
       -> resolution and type checking
       -> the platform's checker over the checked whole program
       -> monomorphization and code generation
```

## Authority is a value

What an application may do is what it is handed. A **capability** is a value
of a type the platform declares. Its methods are the only way to do what it
stands for. The platform constructs its capabilities and passes them to the
functions the application must define. A function that is not handed a
capability, directly or inside a value it is given, cannot use it, so its
signature lists what it does to the world.

The initial capabilities are stateless. A method can return a narrower
capability with state. In safe-cli, `ReadFiles` opens a path and returns a
`FileInput`. It owns one open file. Both types require the `read-files`
grant. The safe checker keeps the file field private, and ordinary ownership
moves the input and drops it when its lifetime ends. A helper receiving a
reader over that input has no operation for opening another path.

## The declaration

```text
(platform NAME
  (modules MODULE…)                         the platform's trusted modules
  (entry QUALIFIED-FN)                      what the generated main calls
  (requires FN…)                            what the application must define
  (capabilities (QUALIFIED-TYPE AUTHORITY)…) the values that are authorities
  (runtime QUALIFIED-EXTERN…)               library externs that are not effects
  (crashes NAME…))                          library functions or modules that end the program
```

`modules` holds the glue, the host, and the checkers themselves (`confine`,
and for a safe platform `safe.checking` and `safe.check`), which run while the
program is compiled and never in it. A module a platform ships that is not
listed, such as `http/api.coil`, is checked as the application is.

## main

The transform finds the one module of the application, other than the
platform's, that defines every name in `requires`. It appends:

```coil
(defn* main [(argc i32) (argv (ptr (ptr i8)))] (-> i64)
  (ENTRY argc argv (primitive/fnptr-of REQUIRED)…))
```

Both names get that module's syntax context, so `main` belongs to the
program and `ENTRY` resolves through the module's import of the glue. It is
an error for the application to define some but not all of `requires`, for no
module to define them, or for the application to define `main` itself.

## The guarantee

Let `R` be the set of definitions reachable from `main` along the compiler's
dependency facts (`code-dependencies`). A fact is recorded whatever made the
dependency:

- an authored call;
- code a macro generated;
- a function whose address is taken;
- each impl method that a conversion to a trait object puts in its vtable;
- what a generic reaches through its bounds at its type arguments;
- every drop.

A constant counts as a definition, because its initializer runs too. Impl
methods are named by their compiled symbols (`TRAIT$OWNER$M`,
`inherent$OWNER$M`), and an impl method belongs to its owner's module.

A build succeeds only if, for every `d` in `R`, reached from `c`, one of these
holds:

1. `d` is the entry, and `c` is `main`.
2. `d` belongs to the platform's modules:
   - If `c` does too, `d` is the platform's own business, and the walk does not
     enter it.
   - Otherwise `d` must be a method of a capability type, and that
     capability's authority must not be denied by
     `--lint-param platform.deny="A…"`. `d` is a leaf.
   - A function of the platform that is no capability's method, such as the
     glue's helpers, is refused.
3. `d` is in `crashes`, by name or by module. It is a leaf: a crash is not an
   effect.
4. `d` is an extern listed in `runtime`.
5. Otherwise `d` is a function of the library or of the application, and the
   walk continues through its facts. A function outside the program's own
   modules that has no facts is refused, since the walk cannot see into it.

In addition, no reachable definition of the application's modules uses one of
the primitives below. A primitive is a fact of its own, whatever spelling the
call uses, so an alias counts as the primitive:

| Primitives | Why |
|---|---|
| `llvm-ir` `machine-code` `linker-address` `volatile-load` `volatile-store!` `alias-load` `alias-store!` `fence!` `write-register!` `csr-read` `csr-write!` `wfi!` `mret!` | reaches outside the language |
| `call-ptr` | calls through a pointer, which the program could have forged |
| `alloc-heap` `free` | takes memory the platform did not give |
| `alloc-static` `alloc-thread-local` | keeps state in a global |

`make-dyn` is allowed. What a trait object can call is a fact recorded where
the object is made.

**No forging.** No form of the application's modules makes a capability:
neither a construction of a capability type (which `code-decl` answers as
`StructDecl`) nor a primitive given one, such as `(zeroed T)`, `(uninit [T])`
or a cast. The rule covers every form of those modules, reachable or not.

The guarantee is about reachability, not imports. Importing a module is not an
effect, and an unused function of an imported module does not affect the
build.

## Safe Coil

A platform that takes safe Coil (`experiments.safe-platforms.cli`) runs one
more check in its checker, after the rules above.
`safe.library/check-interface` checks the modules that are both the
application's (`confine/application-modules`: the program's own modules
outside `modules`) and the program's own (`safe.checking/own-modules`). Only
the designated safe library modules from the pinned checkout may vouch with
`(unsafe …)`. The shared strict policy checks both the resolved module name
and its source file. The platform adds `FileInput` to the library's opaque
types. The reader can manage its own private cursor and buffers using
checked operations. Neither the reader algorithms nor the CLI helpers in
`io.coil` and `commands.coil` have permission to vouch.

File reads and reads from standard input use the same generic `safe.reader`
code. The platform supplies distinct `Source` implementations for `FileInput`
and `Stdin`. Denying `read-files` rejects opening, reading and dropping
`FileInput`, while a program instantiated only at `Stdin` can still run.
Denying `stdin` permits the file-only program. `scripts/verify-platforms.sh`
checks both directions, private fields, forged resources and live line loans.

In a module that may not vouch, an `unsafe` the module's own code wrote is
refused. That is an `unsafe` with something inside it that was written by hand
(`code-macro-of` answers `Handwritten`), or that was expanded from a macro of a
module that may not vouch. An `unsafe` that a safe-library macro wrote around
code the same macro wrote, as `deffn`'s closures are, is the library's to vouch
for.

## Reports

Every refusal starts with `NAME platform:`. It gives the path from `main`, and
points at the call that crossed the line. That is in the application's code
where there is such a call; otherwise the definition (for an impl method, the
form that wrote it); otherwise the declaration. Externs outside `runtime` are
grouped by the crossing: the first function on their path that is not the
application's. Each crossing is reported once, with every such extern beyond
it.

## What it rests on

- **The compiler's facts are complete.** That covers calls, macro-generated
  code, taken addresses, vtables, generics through their bounds, and drops.
  At a generic call site the facts over-approximate: every method of the impl
  that satisfies each bound, and the drop of every type argument, count as
  reached.
- **The application cannot forge a call or a capability.** Without safe Coil,
  this holds only for a program that does not corrupt memory. Plain Coil can
  write through any pointer and can make any value that way: a corrupted
  return address or vtable calls what no fact names, and a capability made out
  of raw memory by a route no form names (a generic helper instantiated by
  inference, say) is not seen. With safe Coil it holds outright. The
  application follows raw memory nowhere, vouches for nothing, and calls
  through no pointer.
- **The platform is trusted.** Its modules are not checked, and its
  capabilities' methods are the boundary. A platform should give an effect
  only to a capability's methods. A method of a non-capability type in its
  modules is refused like any other platform function.
