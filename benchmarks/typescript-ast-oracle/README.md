# Native TypeScript AST oracle

Run `benchmarks/check-typescript-ast-oracle.sh` from the repository root.
It rebuilds the native checker, installs exactly the lockfile dependencies,
compares full trees, and verifies safe rejection of the invalid syntax corpus.
The oracle is development tooling; production parsing and serialization are Coil.

The reference is TypeScript-ESTree 8.71.2 with TypeScript 6.0.3. Both outputs use
module source type and JSX support. Optional positions are disabled. Object key
order and JSON-inexpressible host values are canonicalized; syntax fields, raw
text, defaults, nulls and array order are compared without normalization.

Two reference rejections are pinned rather than silently skipped: computed enum
names and source/defer proposal imports. An invalid Unicode escape in a tagged
template has native cooked value null (JavaScript undefined), while this pinned
TypeScript version returns its raw spelling. That precise discrepancy is
asserted, then every remaining tree field is compared. It is reported separately
from exact tree matches. Unexpected rejection or any additional difference fails.

The static XHTML entity table derives from the reference's factual name/codepoint
mapping; its MIT notice is retained in the frontend's TYPESCRIPT_ESLINT_LICENSE.
`generate-entities.mjs` reproduces the table from the pinned installation.
