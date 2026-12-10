# Compile-time output tier

The supported JavaScript/TypeScript/JSX syntax is declared in
[tsx_grammar.coil](tsx_grammar.coil), including lexical modes, scanner classes,
lookahead and precedence. The language-independent compiler is documented in
[parser-generator](../parser-generator/README.md). See
[GENERIC_MIGRATION.md](GENERIC_MIGRATION.md) for validation and current limitations.

The same grammar generates direct HIR and a native TypeScript-compatible syntax
tree. `direct_parser.coil` selects `hir_output.coil`; `ast_parser.coil` selects
`ast_output.coil`. Each backend constructs its own representation.

## Generation

`tsx_grammar.coil` declares recognition, precedence and child sequencing.
`frontend_spec.coil` and `parser_generator.coil` are compatibility facades.
`output.coil` specializes construction actions before ordinary Coil type checking
and native code generation. `cursor_generator.coil` generates shared cursor
helpers against each backend's concrete state.

`generate.coil` is a registered BeforeExpand metaprogram. It can also be run
directly to emit generated Coil; see the [README](README.md) for commands.

Both frontends consume the sparse event tape produced by the generated scanner.
The HIR state owns its builder, scopes and CFG. The AST state owns syntax lists
and the caller's arena. Backend selection and output lowering happen at compile
time.

`define-frontend-parser BACKEND LOWERING` selects the full production set.
`define-selected-frontend-parser BACKEND LOWERING [PRODUCTIONS]` selects an
explicit subgrammar and links private dependencies; required external parser
roles must still be supplied.

Grammar steps invoke children and pass completed values to constructors.
Construction actions manage allocation, names, scopes and output layout.
Constructor-only bracketed scopes let HIR place a logical expression's right
child in a separate basic block. Actions have Code parameters, optional hygienic
private locals and named concrete backend roles. Unknown actions, arity errors,
malformed schemas, unknown roles/placeholders and recursive expansion fail at
compile time.

## Native AST API

Import `experiments.react-hir-frontend.ast` and
`experiments.react-hir-frontend.ast-parser`:

```clojure
(ast/initialize! arena nodes node-capacity text text-capacity)
(let [result (ast-parser/parse-text! source source-size events event-capacity arena)]
  ;; result.error = ast/OK on success; result.root is a node handle.
  ;; Use ast/node and ast/node-count to inspect the caller-owned arena.
  ...)
```

`parse-text!` resets the arena, scans source, decodes literal values and builds
the complete tree. `parse-tape!` is available for an already scanned parse tape.
Native nodes occupy 40 bytes, use indexed handles and source byte spans, and
represent fixed children plus ordered linked child lists. Identifier/string
values borrow source bytes when possible; escaped strings, JSX entities,
template cooked values, numeric values and bigint decimal spellings are
materialized during parsing. Source bytes must outlive the tree. Node and text
buffers are caller-owned and must outlive all handles. `ast/NONE` denotes an
absent child. Numeric values share an aligned payload with two child handles;
fourth-child handles share storage with tag-disjoint operator attributes.
Transient native expression results use a u96 scalar containing three full
u32 fields; other outputs select their own result representation at compile time.
The recursive Pratt temporary uses a u128 scalar in the AST backend: all 96
expression bits plus a separate 32-bit logical-family attribute. Grammar steps
use input-free `pratt-value`/`pratt-family` queries rather than projecting a
particular layout. The optional `precedence-result-type` backend role selects
this temporary's type; its default is the typed `pratt-output/Progress` used by
HIR and the independent tree backend. This changes no public AST fields.

Use at least `source-size` packed event slots. The packed source limit is
536870911 bytes. Arena capacities must fit u32; exhaustion reports a capacity
error without writing past a buffer. Node/text requirements depend on syntax:
there is no one-node-per-byte guarantee. The checker uses `2*size+32` node slots
and a larger text buffer, but callers must handle exhaustion rather than assume
these heuristics cover arbitrary inputs. Check every parse result before using
its root. Error offsets are byte offsets.

`ast_json.coil` writes the native tree as TSESTree-compatible JSON. It omits
optional `range`/`loc` metadata (the oracle also disables these). Native spans
remain available; this is not a promise of TypeScript compiler API `ts.Node`
objects or UTF-16 position compatibility. JSON-inexpressible bigint, RegExp and
nonfinite number host values become null; `bigint` and `regex` semantic fields
are retained. Serialization is separately bounded and is outside parser timing.

## Verification and benchmarks

From this directory: `coil test --suite react-hir-frontend`.
From the repository root:

```sh
benchmarks/check-parser-output-contract.sh
benchmarks/check-generated-direct-parser.sh
benchmarks/check-grammar-authority.sh
benchmarks/check-typescript-generated-core.sh
benchmarks/check-react-hir-syntax-fixtures.sh
benchmarks/check-typescript-type-oracle.sh
benchmarks/check-typescript-ast-oracle.sh
node benchmarks/compare-native-ast.mjs
```

The AST oracle pins TypeScript-ESTree 8.71.2 and TypeScript 6.0.3. It compares
complete JSON trees, including raw spellings, defaults, nulls and child order;
it does not discard inconvenient fields. Two existing accepted fixtures use
syntax rejected by that reference (computed enum names and proposal imports).
One invalid tagged Unicode escape exposes a pinned upstream cooked-value
 discrepancy, checked explicitly and reported separately. See the oracle README.
These tests establish compatibility on the covered grammar, not complete
ECMAScript/TypeScript conformance.

The benchmark produces separate identical-byte JS, typed TS and TSX inputs for
both parsers, selects matching Oxc source modes, alternates execution order and
records seven samples, compiler/Oxc revisions and source hashes in
`target/native-ast-comparison/results.json`. Both timers include arena reset,
lexing and complete native AST construction; neither includes JSON, semantics,
CFG building, allocation of reusable buffers or 20 warmups. Each sample parses
1000 times. Oxc receives its own allocator and Coil receives caller-owned arenas.
Opaque barriers keep complete AST buffers observable. Compare medians and inspect
all samples; these synthetic workloads do not establish universal superiority.
`AST_BENCH_SAMPLES` changes repetitions of the measurement, with a minimum of 3.
`OXC_DIR`, `COIL_COMPILER` and `CARGO_TARGET_DIR` select tool locations.

## Performance status

The fully declarative parser does not yet meet the required 1.50x Oxc throughput
on every benchmark. Current measurements are retained in
`target/native-ast-comparison/results.json` and the project parser-generator pad.
The benchmark checks complete tree hashes, node counts and source/binary hashes,
and fails when any workload misses the target.

Earlier measurements in `benchmarks/native-ast-results.json` and
`benchmarks/native-ast-50-progress.json` describe earlier implementations. They
do not measure the current fully declarative compiler.
