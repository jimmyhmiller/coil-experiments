# React HIR frontend experiment

The supported JavaScript, TypeScript, and JSX grammar is declared in
[`tsx_grammar.coil`](tsx_grammar.coil). It includes lexical rules, Unicode names,
expressions and precedence, bindings, statements, functions/classes, modules,
TypeScript types/declarations, JSX, lookahead, and the sparse scanner policy.
The earlier rule modules and `frontend_spec.coil` forward to that file.

A language-independent compiler generates both a native AST parser and a HIR
parser. Output actions construct their respective representations and manage
storage/scopes. The grammar contains the recognition decisions. See
[FRONTEND_DSL.md](FRONTEND_DSL.md) for the declaration model and
[GENERIC_MIGRATION.md](GENERIC_MIGRATION.md) for validation and remaining work.
The supported slice is narrower than the complete TypeScript language, and the
Oxc speed target remains unmet.

## Compile, run, or emit

`generate.coil` is the generator metaprogram. The parser driver below is a
consumer of its generated parser:

```sh
coil build benchmarks/react-ast-check.coil -o target/react-ast-check
coil run benchmarks/react-ast-check.coil -- path/to/input.tsx
```

The parser module imports the registered `BeforeExpand` metaprogram. It can also
be loaded explicitly with `--use src/experiments/react-hir-frontend/generate.coil`.
Run the metaprogram directly to obtain the generated Coil program:

```sh
coil run src/experiments/react-hir-frontend/generate.coil \
  src/experiments/react-hir-frontend/ast_parser.coil > target/generated-ast.coil
coil check target/generated-ast.coil
```

Generation replaces `generate-parser`, `generate-lexical`, `generate-scanner`,
`generate-projection`, and `generate-cursor` declarations with Coil definitions.
Normal compilation uses the standard Coil toolchain.

## Pipeline

1. The grammar declares a character-class graph and a lexical bitmap machine.
   Both scalar and sparse-event scanner kernels are compiled from that data.
2. The frontend joins vector chunks and applies the declared visibility and
   interpolation-boundary projection.
3. The tape compactor writes visible positions/kinds into caller-owned buffers.
4. Closed lexical and attributed productions recognize syntax over the logical
   cursor and immutable source slice.
5. Construction actions produce the native AST or HIR. There is no runtime
   output interface or intermediate syntax conversion required.

Packed positions use 29 bits. Larger sources use the existing split event
layout. Capacity checks and source bounds remain part of the buffer/cursor
contracts. Unicode identifier intervals are pinned to Unicode 15.1; the
compressed reference table is used only for development tests and regeneration.

## Checks

Run member suites from their package directories:

```sh
(cd src/experiments/parser-generator && coil test --suite parser-generator)
(cd src/experiments/react-hir-frontend && coil test --suite react-hir-frontend)
node tests/parser-generator/check-invalid.mjs
node tests/parser-generator/check-boundaries.mjs
node tests/parser-generator/generate-identifier-grammar.mjs --check
sh benchmarks/check-grammar-authority.sh
```

The AST fixture driver, HIR comparison, TypeScript-ESTree oracle, identifier
oracles, arrow matrix, and output-contract checks provide additional coverage.
`benchmarks/compare-native-ast.mjs` checks correctness and measures full native
AST construction against Oxc. It retains the 1.50x target and reports failure
until every case meets it.
