# Supported TSX grammar

`tsx_grammar.coil` is the authoritative declaration of the currently supported
JavaScript, TypeScript, and JSX syntax. It contains the terminal and operator
schema, Unicode identifier rules, lexical goals, typed productions, lookahead,
scanner state machine, character classes, and scanner projections. The old
`*_rules.coil` modules and `frontend_spec.coil` are compatibility forwarders.

The factories in that file compose grammar data. They do not inspect a runtime
source pointer or emit native recognition bodies. The resulting parser program
has four record kinds:

- `lexical-family`: closed PEG rules, tokenizer goals, and recognizer roots.
- `attributed-rule`: typed parameters, attributes, child references, and steps.
- `observation-source`: immutable views over a host's logical cursor protocol.
- `entry-rule`: a grammar body and an output constructor that owns its storage.

`experiments.parser-generator.program` links those records. It imports no
frontend grammar or output backend. Its PEG, tokenizer, attributed-sequence,
bitmap-machine, and projection compilers are shared facilities. Generated
functions call concrete output constructors. Large finite lexical expressions
can use the generic compiler's compact PEG-table executor; other expressions
lower to Coil control flow. Both paths are implemented in Coil.

## Attributed rules

An attributed rule supplies `function`, `parameters`, `result`, `fallback`,
`inputs`, `references`, and `steps`. Inputs are evaluated once. The compiler
supplies `out` for the host state and `rule-fallback` for the typed fallback.
Parameters and references are checked before code emission.

Steps express consumption, matching, predicates, choices, folds, repetition,
child calls, and construction. `construct` invokes a registered output action;
it cannot contain arbitrary native calls. A bracket's enter/leave actions own
construction state and scope restoration, including failure paths. Child
recognition remains in its step sequence.

Rules commit syntax failures by default. `(failure probe)` returns the fallback
for a failed predicate without creating an implicit syntax error. It does not
roll back consumption or clear a resource error. Immutable lookahead uses
`observation-source` and the bounded `fold-lookahead` primitive.

`source-byte` observes one bounded absolute offset. `span-equal` compares two
bounded source spans without consuming input. Invalid bounds produce sticky
resource errors. `require-prefix-end` can additionally declare the syntax-error
anchor, while resource failures retain their actual offsets.

## Lexical scanning

`scanner-classes`, `lexical-machine`, and `scanner-projection` are grammar data.
The scalar scanner and the scanner that skips ordinary spans are compiled from
the same state declaration. Transitions can test classes and boolean registers,
emit bit planes, change mode, and assign registers. Defaults are restricted to
idempotent span actions. The SIMD transition prefilter is derived from those
transitions. The fused scanner and independent vector/scalar kernels share the
same alphabet.

The remaining scanner files bind generated functions, join chunks, compact
bitmaps, and provide cursor storage. AST/HIR actions construct values, record
names/scopes, and manage storage; they contain no parser continuations.

## Running and selecting grammars

`generate.coil` is the `BeforeExpand` metaprogram. Parser modules declare
`generate-parser`; other modules use `generate-lexical`, `generate-scanner`,
`generate-projection`, or `generate-cursor`. An import enables the metaprogram
for an ordinary `coil build` or `coil run`. It can also run directly to emit the
generated Coil source.

The compatibility `define-selected-frontend-parser` API selects declared roots
and links their private grammar dependencies. Explicit backend roles provide
external children. An unknown root or unresolved required role is an error;
selection never substitutes a permissive parser.

To change syntax, edit `tsx_grammar.coil`. To add a general parsing operation,
extend the generic compiler and test its resource and matching contracts with
an independent grammar. Unicode regeneration updates the identifier factory in
that same file; its compressed reference table is development-only data.
