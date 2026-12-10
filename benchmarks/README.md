# React HIR frontend benchmarks

## Direct native AST comparison

Current normal-Coil validation (2026-10-20): 197 generator tests pass; AST and HIR
each accept 92 valid corpus files and safely reject 160 invalid files. The AST
oracle reports 134 matching trees, two pinned reference rejections and one
pinned upstream discrepancy. All 108 independent function declaration cases pass.
The 143-case arrow matrix has nine acceptance discrepancies per backend
(eight distinct sources, one duplicate); conditional alternatives containing arrows
are rejected incorrectly. The stale calling convention test now uses
`:cc (cc/Fast)`; all three storage/ABI tests pass. The event-reference test
now declares its packed `u128` precedence result. The full frontend suite runs
209 tests: 207 pass; the AST parameter-kind and failed-block cursor assertions
fail on both the original compiler and the staging-memory candidate.
The candidate reduces the traced suite build peak from 22.35 GB to 12.68 GB
(213 to 199 seconds); it does not change those test outcomes.
The fix is now installed globally as Coil `daa36938`. An ordinary AST checker
build peaks at 4.95 GB and takes 61.7 seconds; its TSX example runs successfully.
Current logs and reports are under `target/normal-coil-check/`.

The performance figures below are historical and are not measurements of the
new normal-Coil build path.

The frontend migration is unfinished. The latest diagnostic generator candidate
reaches **53.7% / 48.0% / 48.6% of Oxc** for JS/TS/TSX, with changes versus the
unchanged compact generator of **−0.9% / +0.7% / +1.6%**. This is not an accepted
performance win. Its completed export peaks at **8.26 GB**, above the retained
6.7 GB guard; completion required an explicitly separate 10 GB diagnostic limit.
Those historical results used a custom LLVM pipeline that has been removed;
they do not describe the normal Coil build path. See [the historical results](parser-smart-compilation-results.json).

The earlier shared-callable-family
checkpoint reaches **55.9% of Oxc throughput for JavaScript, 48.9% for TypeScript,
and 51.0% for TSX**. Ours measures 0.10745 / 0.09032 / 0.13342 GB/s versus
Oxc 0.19233 / 0.18486 / 0.26152 GB/s. The 1.50× target fails on every case.
This is slower than the preceding function-expression checkpoint
(59.5% / 51.7% / 51.8%). The declaration migration remains in place.
Full samples, frozen source, clean compiler identity and build proofs are in
[`generic-parser-oxc-progress.json`](generic-parser-oxc-progress.json).

Both outputs pass 252 corpus classifications and 101 independent declaration
cases; 134 independent AST trees match with the documented pinned-reference
exceptions. All 252 optimized AST corpus checks pass their full-tree
hash/diagnostic checks. Sharing lexical graphs preserves all 252 AST and 252 HIR
outputs/diagnostics exactly against the pre-sharing declaration checkpoint.
Compilation completes under the unchanged 6.7 GB process-tree guard; exact
workflow peak is 6.55 GB. This remains above the approximate 5 GB target.
Later source edits must be marked unmeasured until a new complete comparison.

Run `node benchmarks/compare-native-ast.mjs` to build and measure the new native
AST backend against Oxc AST parsing. It feeds identical files to both binaries,
uses JS, TS and TSX source modes, includes reset/scanning/literal decoding/tree
construction, excludes serialization and semantics, warms both allocators and
alternates seven measurement pairs. Oxc uses its upstream release profile
(opt-level 3, fat LTO, one codegen unit, abort panics). Coil uses ordinary `coil build --release`, with its C timing/observation helper
linked through Coil. No separate LLVM tools or IR rewriting are used.
The driver requires 1.50× on every case and exits unsuccessfully when the target is missed.
Complete last-timed-tree hashes are checked after
timing against an independently compiled checker.
Samples, machine/compiler revisions, input hashes and binary hashes are saved in
`target/native-ast-comparison/results.json`. See the frontend's
[output backend documentation](../src/experiments/react-hir-frontend/OUTPUT_BACKENDS.md).

Run `benchmarks/check-typescript-ast-oracle.sh` for complete-tree compatibility
against the pinned TypeScript-ESTree oracle and safe invalid-input rejection.

The older HIR comparisons below measure additional semantic/CFG work and are
separate from the native AST comparison.

## Large shared-subset comparison

`react-hir-direct-large.coil` and `oxc-parser-benchmark/src/main.rs` use the
same 165,000-byte, semantically valid ECMAScript module. Each repeated function
declaration lives in an independent block scope, so Oxc's semantic diagnostics
must remain empty; this is not an error-path benchmark.

Run the Coil text-to-SSA/CFG frontend benchmark with:

```sh
COIL_COMPILER=/path/to/simd-capable/coil \
  benchmarks/run-react-hir-direct-large.sh
```

Run the local Oxc comparison with:

```sh
OXC_DIR=/path/to/oxc benchmarks/run-oxc-parser-comparison.sh
```

The Oxc runner reports three relevant endpoints:

- parse only: source text to Oxc AST;
- parse + semantic: AST plus syntax checks, scopes, symbols, and references;
- parse + semantic + CFG: the preceding endpoint plus Oxc's optional CFG.

The Coil `text-to-ssa` endpoint includes scanning, direct parsing, lexical
scopes/bindings/references/captures, CFG construction, and SSA-valued IR. Oxc's
CFG endpoint is therefore closer than parse-only, but still does not construct
the SSA-valued IR produced by Coil.

At the time this benchmark was added, generic SIMD types required Coil's
`simd-foundation` branch (`d51cfcc`, containing `cbb723f`). That work was not yet
an ancestor of Coil `main`, so a compiler installed from `main` could not build
this benchmark.

## TypeScript coverage gate

Build the standalone parser-and-verifier executable, then score one or more
real source trees:

```sh
COIL_COMPILER=/path/to/simd-capable/coil \
  benchmarks/build-react-hir-check.sh

REACT_HIR_CHECKER=target/react-hir-check \
  benchmarks/run-typescript-coverage.sh PATH...
```

The runner recursively selects `.ts` and `.tsx` files while excluding generated
dependency/build directories. Oxc first parses each file using its extension-
selected TypeScript or TSX source mode; invalid reference inputs are excluded.
Every accepted file is then parsed directly to Coil IR and passed through the
full IR verifier. Coverage is reported both by whole files and source bytes.

`check-typescript-type-oracle.sh` is the structural type-grammar gate. It parses
isolated canonical specimens independently with Oxc and the generated Coil
frontend, projects both trees into the same post-order type/signature shape,
and requires exact equality. It also compares every principal node's source
span and pins operand counts/immediate flags for modifier-rich cases. Its Rust
match over `TSType` is exhaustive, so an
Oxc type variant addition breaks compilation until the catalog and
normalization are updated. The catalog covers every non-JSDoc `TSType` variant
and all five `TSSignature` variants. This is stronger than corpus acceptance:
it caught the previous loss of every `${...}` operand in template-literal types,
the `(A)`/function-type ambiguity, and multiple delimiter/trivia span errors.

The initial frozen local corpus consists of:

- `aot-kit-gradual/tests/typescript`;
- `tbpk-bench/tanstack-app-turbo/src`;
- `bingo-generator` (excluding dependencies and build output).

It contains 396 Oxc-valid files and 730,554 bytes. Before TypeScript expansion,
the generated frontend accepts and verifies 1 file / 211 bytes: 0.25% by files
and 0.03% by bytes. The goal gate requires at least 80% on both metrics; neither
metric may substitute for the other.
