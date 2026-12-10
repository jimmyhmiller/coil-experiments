# Declarative TSX status

The production syntax migration is implemented in `tsx_grammar.coil`. The
supported JavaScript/TypeScript/JSX grammar, lexical goals, scanner classes,
lexical modes, lookahead, and scanner projections are declared in that file.
`parser_generator.coil` is a compatibility facade. The generic compiler accepts
closed grammar records and has no frontend dependency. AST/HIR output actions
receive parsed attributes and own construction/storage effects.

This preserves the supported language slice; it is not a claim of complete
ECMAScript/TypeScript conformance. The AST reference corpus retains its pinned
reference exceptions. The 143-case arrow matrix retains its 18 baseline backend discrepancies
(nine per backend), with no execution or oracle failures. The conditional-arrow
acceptance bug remains open.

## Validation

The migration checkpoints preserve all 252 existing AST and HIR fixture results
against their preceding checkpoints. The independent AST comparison covers 134
trees, with two pinned reference rejections and one pinned upstream discrepancy.

Compared with the captured starting HIR binary, nine invalid inputs stop with
fewer consumed events. Their error codes and source offsets are unchanged. The
closed sequences stop after the first failing child instead of continuing into
a terminator or a later import/export component. The comparison reports retain
these differences explicitly.

The final member suites pass 214 generic tests and 209 frontend tests. All 74
negative grammar fixtures reject with their expected diagnostics.

The generic tests cover typed fallbacks, immutable observations, span
backreferences, bounded source bytes, probe failures, lexical state transitions,
and optimized/reference PEG behavior. Negative grammar fixtures reject native
escapes, malformed declarations, invalid references, and unsafe scanner actions.

The architecture gate is `tests/parser-generator/check-boundaries.mjs`.
`benchmarks/check-grammar-authority.sh` mutates a separate source snapshot,
compiles it normally, and checks production shapes, keyword changes, annotation
markers, word operators, JSX delimiters, missing roles, and the scanner alphabet.
It never edits the working grammar.

Two old frontend assertions described earlier representations: binding nodes
were expected to have reference-node tags, and invalid control transfers were
expected to advance to a block closer. They now check binding tags and the
first-failure position before the statement terminator.

## Performance remains open

The full text-to-materialized-AST comparison is
`node benchmarks/compare-native-ast.mjs`. It builds ordinary release executables,
checks tree hashes and node counts, alternates measurements with Oxc, and keeps
source/compiler/binary hashes in its report. JSON serialization and semantic
analysis are outside its timed region.

The required speedup has not been achieved. Seven alternating-order release
samples on Apple M2 Max measured 0.427x Oxc on JS, 0.391x on TS, and 0.342x on
TSX. This is a substantial regression from the earlier specialized parser.
Measurements, measured sources, build proofs and profiling evidence are retained
in `target/tsx-declarative` and the project parser-generator pad. The benchmark
keeps its 1.50x target and fails when any case misses it.
