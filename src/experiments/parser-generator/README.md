# Language-independent parser generator

This is a Coil-native PEG compiler. It takes rule expressions as compile-time
`Code` and emits Coil rule functions. Large finite byte-matching expressions
use compact tables executed by a shared runtime matcher; recursive rules and
other PEG operators compile to function calls and control flow. There is no
language dispatch in the compiler, recognition callback, token scanner supplied
by a language, or production-specific strategy.

Three complete example grammars use the same compiler without modifying it:

- `json.coil`: JSON, including number syntax, escapes, recursive arrays/objects,
  JSON whitespace, and valid UTF-8 for unescaped string contents.
- `expression.coil`: arithmetic, prefix signs, precedence, right-associative
  exponentiation, parentheses, identifiers and chained function calls.
- `config.coil`: a small configuration language with section headers, dotted
  keys, assignments, arrays, quoted strings, booleans, signed integers, comments,
  and significant line endings. This is its own language, not TOML.

## Generated SIMD byte runs

Direct repetitions of proven one-byte expressions compile to bounded Coil
scans on targets with native 16-byte vectors. The metaprogram specializes
interval comparisons and exact nibble tables from each grammar's byte sets.
Equal membership sets share descriptor data within a grammar family, even when
written differently. Sets with the same predicate shape share a scan function
and pass their own immutable data. Separate grammar compilations own their scan functions.
All constants come from grammar data; no token names, source-input constants,
AST hooks or recognition callbacks enter this optimization.

A short scalar prefix is emitted into the caller as immutable expressions.
The outlined scan has a SIMD loop and scalar tail. Table vectors
initialize outside the vector loop. Every vector load checks that 16 logical
source bytes remain; callers need no padding or alignment. The first rejected
lane determines the exact stopping position. Normal repetition failure
recording preserves diagnostics. Empty and universal sets fold away. Named
rule references retain their normal calls, depth accounting and captures.
Targets without native vectors retain scalar scans.

Interval descriptors store only their lower/upper byte pairs (two to six bytes).
Arbitrary sets use a 32-byte scalar bitmap plus one or two 32-byte nibble-table
pairs. Descriptor storage is emitted as literal Coil data. The generic generator
leaves calling conventions to the enclosing output policy.

Inlining plans use actual emitted Coil rule bodies, including entry checks,
restoration and choice guards. The generator retains those bodies for final
emission and propagates bounded costs through the reachable rule graph.
Forced inlining must fit both a per-rule expansion budget and a caller-weighted
budget; other functions use ordinary compiler inlining decisions.
The caller-weighted budget includes call sites duplicated by inlined callers,
with saturated propagation through the candidate call graph. Recursive rules
retain calls. Ordered rule selection loads its initial lookahead once and
propagates proven byte sets to remove redundant descendant guards; failed
alternatives still preserve rule-entry depth failures and farthest diagnostics.

`byte_simd_test.coil` checks all byte values and lanes, arbitrary two-table
classes, exact allocation boundaries, CST spans, depth/capacity limits and
backtracking/lookahead diagnostics under AddressSanitizer.
`tests/parser-generator/check-simd-sharing.mjs` checks native function sharing
and independent grammar compilations with runtime inputs.

## Define a parser

```coil
(module my-language)
(import "experiments.parser-generator.generator" :use [define-parser])

(define-parser parse document
  [(document (seq (lit "[") (ref word)
                   (many (seq (lit ",") (ref word))) (lit "]")))
   (word (some (range 97 122)))])
```

The generator exports `parse` and stable constants such as
`parse-rule-document` and `parse-rule-word`, numbered in declaration order.
Rule identifiers have no special meaning to the compiler. Start rules are
explicit. Forward references and consuming recursion are supported.

| Expression | Meaning |
| --- | --- |
| `(lit "text")` | Match exact bytes; the empty literal is allowed |
| `(range LOW HIGH)` | Match one byte in the inclusive integer range 0–255 |
| `(utf8-range LOW HIGH)` | Match one canonically encoded Unicode scalar in the inclusive interval |
| `(any)` | Match one byte, including NUL |
| `(end)` | Match end of input |
| `(ref NAME)` | Invoke a named grammar rule |
| `(seq EXPR ...)` | Match all expressions in order; empty sequence succeeds |
| `(choice EXPR ...)` | Ordered choice, trying alternatives until one succeeds |
| `(many EXPR)` | Greedy zero or more repetitions |
| `(some EXPR)` | Greedy one or more repetitions |
| `(opt EXPR)` | Optional expression |
| `(ahead EXPR)` | Positive lookahead, consuming nothing |
| `(not EXPR)` | Negative lookahead, consuming nothing |

`utf8-range` bounds must be scalar integers from 0 through U+10FFFF, ordered
and outside the surrogate block. Intervals may cross that block; surrogate
encodings are excluded. Lowering splits by UTF-8 width and scalar segments into
byte-tuple intervals with explicit per-position alphabets. Consecutive interval
choices can share a compact ordered table. No runtime Unicode decoder or language table
is supplied. Overlong encodings, isolated continuations, truncated sequences,
surrogate encodings and values above U+10FFFF cannot match. CST rules retain
their original IDs and byte spans.

Whitespace, comments, keyword boundaries, escapes, precedence and associativity
are grammar rules. The core supplies none of them implicitly. For example,
`expression.coil` encodes precedence as a rule hierarchy and right associativity
as consuming recursion. There are no expression-language operators in the core.

This is PEG ordered choice, not regular-expression backtracking or longest
match. `(seq (choice (lit "a") (lit "ab")) (lit "c"))` rejects `abc` because
the first alternative already succeeded. Repetition is similarly possessive.

## Parse and inspect the result

Import `experiments.parser-generator.runtime` and allocate caller-owned
`runtime/Node` storage. Call:

```coil
(parse source nodes capacity depth-limit)
```

`source` is a `(slice u8)`, `nodes` a `(ptr runtime/Node)`, and both limits are
`i64`. The parser requires the entire input to match. It returns `runtime/Result`
with `ok`, `consumed`, `count`, `error` and `offset` fields. `error` is `OK`,
`SYNTAX`, `CAPACITY` or `DEPTH`. Failure returns `count = 0`; ignore the storage
contents on failure. A syntax error's offset is the farthest failed byte
position, including speculative alternatives. Predicate internals do not leak
their diagnostic positions. Resource errors identify the exhaustion position.
`offset` is meaningful only on failure. Positions and ranges are byte offsets.

Every successful rule call produces a preorder CST node with `rule`, `start`,
`end` and `next` fields. `next` is the first index after that node's subtree.
The root is index zero. Direct children start at `parent + 1`; advance to each
child's `next` until reaching the parent's `next`. Nodes for abandoned
alternatives, failed optional/repeated matches, and lookahead are discarded.

The parser borrows its input only for the duration of the call. Nodes contain
indices and offsets, not source pointers; keep the original bytes if a visitor
needs their text. Output visitors run after successful parsing. They can inspect
the CST and construct domain values, but the grammar has no facility for them to
recognize syntax or control the cursor. The expression differential harness
constructs an AST from the CST and checks it against an independent Pratt parser.

There is no fixed number of nodes per input byte for arbitrary grammars. Handle
capacity exhaustion by providing more storage and retrying. Rule recursion is
bounded by the caller's depth limit. Node storage exhaustion and recursion
exhaustion are fatal to that parse attempt; choice, optional rules and repetition
cannot swallow either error. The runtime does not allocate.

## Prefix recognition without a CST

`define-recognizer NAME START RULES` accepts exactly the same grammar operators
and validation as `define-parser`. Its generated entry point is:

```coil
(NAME source start-offset depth-limit)
```

It recognizes a prefix beginning at an explicit byte offset and returns
`runtime/Result`. On success, `consumed` is the absolute ending byte offset,
`count` is zero, and there is no node storage to allocate. Input after that
offset is allowed; put `(end)` in the grammar to require full consumption.
Invalid starting offsets return `POSITION` without accessing source bytes.
Depth exhaustion remains a distinct fatal error. Callers can construct values
from a successful span; the grammar cannot call an external recognizer or use
output construction to change syntax acceptance.

The expression compiler is shared between both policies. Acyclic recognizer
rules with bounded expansion costs inline into callers, allowing native
optimization to remove unused state and diagnostics. Recursive and oversized
rule graphs retain depth-checked function calls. Fixed-point dependency analysis
and saturated expansion costs avoid exponential analysis and forced code growth
on shared rule graphs.
Generated-grammar differentials exercise both policies against the same
independent PEG interpreter.

Only reachable rule bodies are lowered and emitted. Every supplied rule is still
validated, and every declared rule constant retains its original index,
including unreachable rules. Lexers root every token and trivia alternative.
Lexer selection and recognition consume the same lowered graph. Lexer goals
with only `emit` alternatives compile to a single attempt; goals containing
`skip` retain the general loop. These decisions use declaration data only.

Large finite, call-free subexpressions can lower to compact PEG programs rather
than duplicated native syntax. The program format supports only byte ranges,
literal byte strings, sequences, ordered choices, and end assertions. Byte-set
and disjoint-prefix proofs use the same shortcuts as native lowering, so skipped
alternatives do not alter failure offsets. Selection
depends on operator count (currently above 16), never on rule names or a source
language. Rule calls, captures, repetition, and predicates retain their existing
lowering. The table executor preserves rollback and farthest-failure diagnostics;
rule entry, CST construction, and depth checks remain in generated functions.
Flat generated bindings and parameters use Coil's primitive native forms to
avoid retaining redundant binding-macro expansions.

Repeated expressions that provably consume exactly one byte without captures,
rule calls or partial matches compile to a byte-set scan loop. This includes
ranges, one-byte literals, their choices and a byte-set predicate followed by
`any`. The optimization applies to both output policies and preserves failure
offsets. Rule references retain their ordinary calls and CST nodes.

Ordered choices with nonnullable alternatives and proven disjoint first-byte
sets can dispatch on one source byte. The proof is conservative: nullable
prefixes, overlapping sets and alternatives containing any rule call retain
ordinary PEG choice. Excluding
rule calls preserves CST/depth exhaustion and diagnostic behavior when an
otherwise unchosen rule could fail. The directed choice retains the same
transactional rollback and farthest-failure accounting as ordinary choice.
When an entire choice is a proven one-byte set, it instead compiles to one set
test and one cursor advance; there is no second terminal match after dispatch.
Overlapping one-byte alternatives are safe to combine because they have no
partial matches, rule calls or captures.

## Attributed production sequences

`value_sequence.coil` provides a lower-level compiler for committed,
deterministic sequences with typed intermediate values. Its grammar steps are
`(expect BYTE)`, `(bind NAME (call RULE ARG...))`,
`(bind NAME (construct ACTION ARG...))` and a final `(finish VALUE)`.
`(capture VALUE)` captures an available value or `(position)` once.
Arguments are captures, scalar literals, `(position)`, or whitelisted scalar expressions. Arbitrary Code and
recognition callbacks are not grammar steps. Child-rule calls and construction
steps stop when the supplied parse/output health check fails. An unhealthy entry stops before input initializers evaluate.

`compile-sequence` takes the sequence, input captures, a static rule-link table,
and cursor operations. Input expressions evaluate once into hygienic locals.
The rule table validates names and arities; it is a linking boundary, not proof
that a linked function was generated from a grammar. The frontend currently
links its conditional sequence to the legacy expression parser, so that path
is only partially migrated. Construction markers are lowered by an output
policy; the migrated conditional policy supplies storage views without a
source or cursor.

`compile-with-lookahead` takes explicit `CursorOperations`: position, expect,
nonconsuming byte lookahead, immutable source access, error reporting, EOF and
source-span commitment. Source
and reporting capabilities are required only for bounded source predicates. `(choose [BYTE ...] THEN ELSE)` selects exactly
one producer by its byte prefix; it is committed selection, not backtracking.
`(each-separated SEPARATOR CLOSER TRAILING BODY)` repeats an effect sequence,
leaving the closer for a subsequent terminal step. `BODY` must end in
`(finish 0)` and its captures cannot escape the iteration. Separator consumption
advances every repeated iteration, including bodies that deliberately construct
holes without consuming input. Trailing separators require an explicit boolean
policy. Child or output failure stops the sequence.

`(consume-span END)` commits a previously recognized absolute source endpoint
through `CursorOperations.commit`. The endpoint is a scalar value or capture;
the grammar cannot supply executable scanner code. The operation checks cursor
health before commitment and after the adapter returns, and stops subsequent
children and output actions on failure. `byte-cursor/commit-span!` accepts only
monotonic endpoints within the source, preserves errors, and leaves input
untouched on invalid requests. It does not inspect or skip bytes. Empty spans
are permitted; enclosing repetition still requires actual progress. A lexer
cursor may supply the generic `tokenizer/advance-to!` primitive instead.

`(each-until-end BODY)` commits repeated child calls until the EOF operation
reports end of input. `BODY` must finish with `(finish 0)` and its captures stay
inside the iteration. Each successful body must advance the ordered source
position; zero or backward progress fails rather than looping. EOF and child
resource failures stop construction and preserve the existing error. This is
committed repetition: failed iterations do not roll back prior output effects.
Set `CursorOperations.eof` to an input function, such as `byte-cursor/eof?`.
Unused capabilities are declared as `(unavailable)`; a grammar using this
operator without an EOF capability is rejected.

`(each-until [BYTE ...] BODY)` uses the same committed repetition algorithm,
stopping before a complete matching byte prefix or at EOF. The prefix remains
unconsumed; declare the closing terminal steps afterward. Missing closers then
fail through ordinary `expect` steps. This form also requires lookahead, keeps
captures local, and rejects zero/backward progress. Child and lookahead failures
prevent subsequent closing-terminal steps from running; already committed child
input is not rolled back.

`(each-until-match PREDICATE BODY)` uses the same repetition with a restricted
nonconsuming predicate. It accepts `ahead`, bounded `prefix-match`/`span-match`,
pure `capture`, and `choose`/`choose-if` combinations of those forms. Parser
calls and output constructors are rejected, including in unselected branches.
Source predicates propagate resource failures before any body construction.
The predicate leaves input untouched; the surrounding grammar consumes the
terminating syntax. EOF, progress, capture scoping and failure behavior match
the other repetition forms.

`(fold-separated NAME INITIAL SEPARATOR CLOSER TRAILING BODY)` threads a typed
accumulator through the same separated-loop compiler. Each successful body
finishes with its next value; failed iterations cannot update it. Body-local
captures do not escape. `(require PREDICATE)` commits a grammar constraint.

`(fold-until NAME INITIAL STOP BODY)` threads a typed accumulator until a pure
scalar predicate becomes true. STOP can inspect NAME and enclosing captures;
it cannot invoke child rules, constructors or native callbacks. BODY finishes
with the next accumulator and must advance the ordered input position on every
successful iteration, including the last. Zero or backward progress fails
before accepting the next value. Child and construction failures stop the fold
and preserve the existing error. Body-local captures stay local; the final NAME
is available afterward. A true initial STOP skips the body. EOF is not an
implicit successful stop: the body's grammar must establish completion. This
form requires only the ordinary position capability, with no EOF or lookahead
operation. Validation checks even skipped bodies and unused scalar branches.

Scalar operators are `add`, `bit-or`, `bit-and`, comparisons, binary `and`/`or`,
unary `not`, and ternary `if`. Arbitrary Code and native function calls are
not scalar expressions. `(field VALUE NAME)` projects a named record attribute;
NAME must be a literal symbol and VALUE must use in-scope captures or scalar
expressions. Projection is read-only, composes for nested records, and can be
used in a fold's scalar stop predicate. Coil checks the record's field and
result types. It does not invoke a recognizer or supplied callback. The grammar
compiler rejects unknown capture roots and dynamic field names before emission.
Typed token captures additionally support `token-kind`, `token-start`,
`token-end` and `token-flags`; these read immutable token attributes.
`(ahead [BYTE ...])` returns a nonconsuming prefix predicate;
`(choose-if CONDITION THEN ELSE)` selects one typed producer.

`(sequence FAILURE-VALUE [STEPS ... (finish VALUE)])` is a producer containing
another attributed sequence. It can appear in either choice branch. Its local
captures stay inside the sequence; outer captures remain readable. The explicit
failure value has the branch's result type, which may differ from the enclosing
production's result type. Syntax or resource failure remains sticky and stops
the enclosing production before subsequent input or output effects. All nested
steps and both choice branches are validated, including unselected branches.
Sequences cannot be used as nonconsuming repetition predicates or contain native
Code escapes.

`(bracket CONTEXT COMPLETED ENTER [BODY ...] LEAVE FALLBACK)` manages a
constructed context around a sequence. ENTER and LEAVE must be construction
producers, never child calls or input operations. CONTEXT is available in BODY
and LEAVE; COMPLETED is available only in LEAVE and says whether enter/body
finished successfully before cleanup. Body-local captures do not escape.

LEAVE runs once after ENTER returns, including when enter/body reports an error.
It runs before subsequent grammar steps. An already unhealthy sequence does not
enter a new bracket. Enter must return a cleanup-safe context, and cleanup hooks
must preserve prior cursor errors. The producer returns a typed
`BracketResult` with `value` and `ok` fields. A body predicate failure produces
FALLBACK with `ok = false`; a grammar explicitly commits that outcome with
`(require (field result ok))`. Resource/input errors remain fatal. The fallback
is a pure outer-scope value of the body's type. Cleanup failure also makes
`ok` false. There are no input rollback, parser continuations or language-specific
scope operations in this primitive.

A local rejection also stops subsequent body steps when it occurs inside a
produced sequence or fold. No later input operation or constructor runs before
cleanup. Observing the failed bracket result alone still leaves the cursor's
error unchanged; requiring its `ok` field commits that failure.

`(prefix-match RULE START DEPTH)` tests a source prefix without requiring end of
input. `(require-prefix RULE START DEPTH SYNTAX-CODE)` commits the same prefix
recognition and reports a syntax failure at the PEG failure offset using the
caller's positive error code. It preserves resource errors and stops later
effects. Literal zero/negative syntax codes are rejected during validation.
Captured codes are evaluated once and checked before recognizer invocation;
nonpositive values report `100 + ARGUMENT` (105) at the requested start offset.
This is a sticky configuration failure even when the source would match.
Runtime checks apply only to producers that execute; an unselected captured-code
branch cannot raise a configuration error. Optional
`prefix-match` and `span-match` retain ordinary nonfatal syntax misses.

`(require-lexeme RULE START DEPTH SYNTAX-CODE)` captures a typed `tokenizer/Token`
from a linked generated lexical goal. Its linking arity is three: immutable
source, absolute starting byte offset and depth limit. It shares required-prefix
error-code validation and sticky resource handling. EOF and syntax misses fail;
success requires a nonempty token within the source at or after START. Leading
trivia belongs to the lexical goal. Recognition does not consume input: declare
`(consume-span (token-end TOKEN))` to commit the captured endpoint. This keeps
lexical selection, token attributes and commitment explicit in the grammar.

`(span-match RULE START END DEPTH)` invokes a linked PEG recognizer on an exact,
bounded, immutable source span without advancing the event cursor. A syntax
mismatch returns false. Invalid bounds or PEG resource failure report a fatal
error at the source offset and stop the sequence; they cannot become a fallback
alternative. Codes are `100 + PEG error`, including depth 103 and position 104.
Preflight validation checks every branch and scope before code emission. Tests
verify that malformed definitions retain their diagnostics and native builds
produce no executable. Unrelated byte-record examples exercise folds, guards,
changed policies, bounded predicates and resource failures.

Tests cover nested lists, different delimiters, typed child values, binary NUL
separators, missing children, strict/trailing forms, bounds and output exhaustion.
The frontend array/object adapter uses these operators but still links legacy
element/spread rules and legacy output state. This API does not yet implement
attributed backtracking or precedence. It does not replace the PEG compiler.

`byte_cursor.coil` supplies a checked byte cursor for independent sequence
examples. Tests generate bracketed pairs and binary records with typed captures,
construction ordering, source failures and output resource failures. Invalid
sequence tests verify the declared grammar contract and reject Code escapes.

## Semantic name binding

`name_scope.coil` validates declarations and references in caller-defined
namespaces and parent-linked scopes. It has no source recognizer, language
keywords, allocation, or parser cursor. Grammar annotations supply canonical
byte-string keys and source offsets. Empty keys are valid; nonempty keys require
valid byte storage. The core does not assign a text encoding to those bytes. A reference resolves in its own scope or
the nearest ancestor, including declarations recorded later in that scope.
Sibling and child scopes do not contribute bindings.

The caller owns record arrays, key bytes, and separate hash workspace, all of
which must remain alive and unchanged during validation. Append declarations
in source order so duplicate errors identify the later declaration. Zero
variant masks reject duplicate declarations; disjoint nonzero variants can
merge only within the same group. Namespace-specific forbidden names are
caller-supplied policy data. Capacity/configuration errors are sticky;
semantic validation selects the earliest reported source offset.

Using this module in a frontend establishes semantic binding behavior only.
It does not establish that the frontend's remaining recognition is generic.

## Validation and verification

The compiler rejects duplicate or undefined rules, undefined start rules,
malformed expressions, invalid byte ranges, unknown operators, left recursion
(including indirect and predicate cycles), and repetitions of nullable
expressions. Nullability is computed to a fixed point. Left-recursion checks
follow calls reachable before consuming input. Predicate nullability is
conservative, so some grammars that cannot actually loop are also rejected;
this avoids accepting a potentially nonterminating repetition.

Run the complete verification from the repository root:

```sh
tests/parser-generator/verify.sh
```

This runs Coil unit tests, the core tests with AddressSanitizer and debug bounds
checks, compile-failure fixtures with diagnostic assertions,
freshly generated grammars against an independent PEG interpreter, and
independent JSON and expression differentials. A strict UTF-8 decoder oracle
checks generated scalar intervals in both CST and node-free modes, including
all single-byte inputs and every second byte for leading bytes C0–DF. It also reconstructs the exact
section/key/value data from generated configuration documents. The checks cover
recognition, CST invariants, and expression AST structure. Grammar-change tests
instantiate the same grammar template with different delimiters and separators,
requiring acceptance of the changed language and rejection of the old one.

The native driver prints the complete CST as JSON:

```sh
coil build src/experiments/parser-generator/demo.coil -o target/parser-generator-demo
target/parser-generator-demo json '{"items":[1,true,null]}'
target/parser-generator-demo expression '-2^3^2 + f(4)'
target/parser-generator-demo config 'port = 8080'
```

Each node is `[rule, start, end, next]`. Exit status is 0 for a match, 1 for a
syntax error, 2 for a parser resource error, 64 for usage and 71 for allocation
failure. The driver retries node exhaustion with larger allocations. Command
arguments cannot contain NUL; the parser API itself supports all byte values.

## Relationship to the existing JS/TS frontend

`experiments.react-hir-frontend.parser-generator` is still a specialized
JavaScript/TypeScript code generator with handwritten recognition strategies.
Its quoted-span, numeric-literal and regexp-boundary paths now use generic
attributed recognition/commit sequences in both AST and HIR outputs. Program
completion also uses a generated grammar for trailing trivia and actual source
EOF, instead of trusting sparse-record exhaustion alone. Conditional/binary child construction and
array/object/call list control use the attributed compiler, with explicit legacy
child-rule links and remaining legacy output-state capabilities.
Raw non-ASCII identifier classes now use generated scalar-range grammar
declarations too. The production identifier and word goals now compile reusable
identifier/numeric rule data through the generic lexer API. Native word-end
loops, identifier membership shortcuts and word-length annotation passes have
been removed from the active cursor path. Other lexical modes, initial sparse
event materialization and most syntax strategies remain specialized. See
[the full migration contract](../react-hir-frontend/GENERIC_MIGRATION.md) for
correctness and performance evidence. The migration is incomplete, and the old
Oxc benchmark numbers do not establish the generic compiler's performance.

This core currently uses recursive descent with ordinary PEG backtracking and
no packrat memoization or left-recursion support. It has no linear-time or Oxc
performance claim. Native compilation of a general grammar and the old
frontend's performance are separate properties, tested separately.

`require-prefix-end RULE START DEPTH SYNTAX-CODE` is the committed prefix
operation that returns the absolute recognized end (an `i64`) rather than a
boolean. It does not move the cursor. Syntax failures report the supplied
positive error code at the grammar failure offset; bounds/depth failures use
the same fatal resource codes as other source predicates. A failed sequence
returns its caller-provided failure value and stops subsequent constructions.
This is useful when a token's extent must come from a grammar rather than a
native scanner. It does not by itself make an existing event tape capable of
representing a boundary inside an event.

Overlapping choices can reject a byte outside their combined first-byte set
when every alternative must reject that byte before entering any rule. The
compiler canonicalizes that set to byte intervals. Calls behind a proven
literal, byte-class or positive-lookahead prefix can be excluded on a mismatch;
bare references remain conservative because skipping them could suppress depth
or CST-capacity errors. This optimization derives only from grammar structure
and byte sets, with no language or rule-name checks.

## Grammar-generated lexical goals

`experiments.parser-generator.tokenizer` generates lexers from the same PEG
rules, without native recognition callbacks:

```clojure
(define-lexer example
  [(word (some (range 97 122)))
   (space (some (lit " ")))
   (line (lit "\n"))]
  [(skip space 0) (skip line 1) (emit 7 word)])
```

`define-lexers` compiles several lexical goals against one shared rule graph:

```clojure
(define-lexers
  [[short-first [(emit 0 short) (emit -7 long)]]
   [long-first [(emit -7 long) (emit 0 short)]]]
  [(short (lit "a")) (long (lit "ab"))])
```

Each goal has its own ordered alternatives and generates the same prefix, scan,
peek and next APIs as `define-lexer`. The graph is shared at compile time;
positions, skipped flags, errors and depth budgets remain local to each call.
Goal names must be distinct. Every alternative is validated, including goals
whose entry points are unused. Neither API accepts a native recognizer.

`example SOURCE POSITION DEPTH` returns one `Lexeme` after declared skipped
input. Its `start` and `end` are absolute immutable source offsets, and `eof`
distinguishes end of input from token kind zero. Skipped flags accumulate until
an emitted token; they have no built-in language meaning. Token kinds are
signed 64-bit integers, and skip flags are nonnegative integer bit masks.
Alternative order is PEG priority, not longest-match arbitration. Declare
longer punctuation first or use explicit boundary predicates where needed.
Every emitted or skipped rule must consume input.

`example-scan SOURCE POSITION TOKENS CAPACITY DEPTH` scans the complete remaining
source into caller-owned `Token` storage. It retains the written prefix count
on failure, reports capacity at the next unwritten token's start, and returns
trailing skipped flags separately. Unknown suffix bytes cause a syntax error;
they are never discarded. Depth and bounds errors remain distinct, and a fatal
rule error cannot fall through to another alternative. Error offsets are the
farthest failure within the current lexeme, not a stale earlier attempt.

A parser selects its lexical goal by selecting a generated lexer entry point.
This permits context-dependent goals such as code, regexp input or JSX text
without teaching the engine those language concepts. `lexer_examples.coil`
contains three declaration-only examples. The independent differential checks
both entry-point forms, token metadata, byte spans, consumed prefixes and trivia
flags. It compares failure-offset bounds rather than claiming exact oracle
failure offsets, since host regexes do not expose PEG failure traces.

The JS/TS frontend's `identifier-end!` now calls an identifier lexical goal
generated by this API. That path uses the source-position cursor below and
adapts the resulting span to the existing event tape. The rest of the
precomputed tape and specialized frontend cursor remain migration work.

Each declaration also generates `example-peek CURSOR` and
`example-next CURSOR`, using `tokenizer/cursor SOURCE POSITION DEPTH`.
The cursor's position precedes skipped trivia. Peek does not move it; switching
goals reexamines those same bytes, including leading whitespace. These entry
points call the generated recognizers directly and accept no native recognition
callbacks. They currently recompute lookahead without a cache.

`tokenizer/mark` and `tokenizer/reset!` save and restore position and previous
token end. Resource and position failures remain sticky across reset and goal
changes; syntax mismatch permits trying another lexical goal. Next commits a
successful token's end. At EOF it consumes remaining trivia while preserving
the previous token end for syntax-node spans. `tokenizer/advance-to!` commits an
exact monotonic source offset after the caller's grammar has recognized it;
it checks bounds, not language membership. This supports source-span grammar
rules whose boundaries differ from a previously peeked lexical goal.

Rule definitions can be exported as quoted `Code` vectors and reused by other
declarations. For example, a grammar library can return `[(digit (range 48 57))
(number (some (ref digit)))]`. A consumer splices that vector into its complete
rule set with `~@`, adds its own rules, and passes the result to `define-lexer`
or `define-recognizer`. Each complete rule set goes through the same validation,
including duplicate names, missing references and nullable repetitions.

Use `(generator/scope-rules \`numbers (number-rules/rules))` when independent
libraries reuse local helper names. It returns a rule vector with definitions
and `ref` operands renamed, such as `numbers--number` and `numbers--digit`.
Literal strings, byte/Unicode ranges and PEG operators are unchanged. All
references must resolve inside the supplied library; connect libraries through
wrapper rules in the composed grammar. Reusing a scope that creates duplicate
names is rejected by the final grammar validation. Scoping does not bypass
left-recursion, nullable-repetition or resource checks.

The frontend's `identifier_rules.coil` and `numeric_rules.coil` supply such rule
data to two lexical goals and the numeric span recognizer. Its independent
qualified-name test reuses the identifier rules to recognize `π::Name` as one
token, while the original word goal recognizes only `π` at that position.
These libraries contain language declarations; the generic compiler has no
dependency on them.

`(probe-lexeme RULE START DEPTH)` observes a generated lexical goal without
consuming source. It returns a `TokenProbe` containing a `matched` flag and the same token
attributes as `require-lexeme`. Mismatch or EOF sets `matched` to false; zero
and negative token kinds remain valid. Position, configuration, and
recognizer resource errors remain fatal cursor errors. A grammar can select an
alternative from `matched` and `token-kind` and commit `token-end` explicitly; no native
recognition callback is involved.

`(fold-while ACC INITIAL OBSERVATIONS BODY)` folds while a closed observation
sequence finishes with true. Observations may bind nonconsuming probes and pure
attributes; their captures are visible only inside that iteration's body.
Observation code cannot consume input, call child parsers or invoke output
constructors. A false predicate stops without consuming. Every executed body
must advance input, and observation/body resource errors remain fatal. This
supports precedence-driven parsing without weakening stalled-loop detection.

`(fold-lookahead ACC INITIAL FRONTIER STOP BODY)` threads an accumulator over a
read-only view of the source. `FRONTIER` projects a source offset from `ACC`;
`STOP` is a pure predicate. Each body must increase that offset, keep it within
the source bounds, and leave the parser cursor unchanged. The initial offset
is checked too. Reaching the end is allowed; reading beyond it is not.

Unlike an input-consuming fold, the view can carry its own input marker and
nesting attributes while the parser remains at the rule entry. Constructors
receive completed attributes, and declared child observations supply input
items. A stalled, out-of-bounds, or consuming body fails the fold. A child that
violates the read-only contract is rejected; this operation does not provide
rollback for that child's mutations. Source and cursor resource errors remain
fatal. `lookahead_fold_test.coil` exercises unrelated prefix counting, digit
summing, and balanced-group views, including these failure paths.

Recognition-only choices and lexical alternatives share grammar-derived
first-byte guards. A group is skipped only when every candidate is proven to
reject that byte before nested-rule effects; the failure path preserves the
rule-entry depth protocol and farthest offset. Unknown prefixes keep their
original ordered calls. Recognition markers are added after grammar validation
and active-rule analysis. Capturing rules retain their node-building paths.

Overlapping FIRST sets can also exclude individual alternatives. For a choice
whose branches all have proven, nonnullable, effect-safe prefixes, the compiler
loads the current byte once and emits a guard for each branch while retaining
the original PEG order. A guard rejection records the same failure at the
branch entry. Matching prefixes still execute their original bodies, including
rule entry, capture capacity and fatal depth checks. This avoids repeated failed
prefix parsing without duplicating bodies into byte-specific copies. Balanced
subgroups receive union guards too, so one byte test can exclude many branches
at once while overlapping candidates still run in their original order. Nullable,
unknown or unsafe prefixes keep the ordinary ordered-choice lowering.
The decision-tree strategy has a minimum size budget of eight alternatives;
smaller overlapping choices retain short ordered chains. Subgroup guards are
emitted only for groups of at least four alternatives. This controls code growth
without changing recognition. Proven one-byte branches advance directly after
their guard rather than testing the same byte again.

The compiler also propagates a guard's proven byte class into nested choices
and removes implied tests. Fragmented byte sets use a bounded immediate mask
when they span at most 64 values, otherwise an immutable 32-byte membership
table. Empty and contiguous sets retain simpler constant/range tests. These
representations are computed from grammar data and cover all 256 byte values;
narrow masks guard their shift before evaluating it. `byte_set_test.coil`
checks high-bit masks, shifted ranges, NUL, inversion and degenerate sets.
