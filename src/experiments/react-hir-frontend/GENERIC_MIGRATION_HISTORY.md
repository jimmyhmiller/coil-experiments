# Historical migration notes

These are preserved phase notes. Words such as "current" refer to the snapshot
being discussed, not the present working tree. Use GENERIC_MIGRATION.md and the
progress JSON for current status. Measurements apply only to their frozen sources.

# Full generic parser migration

**Incomplete.** The production frontend still uses specialized parsing paths.

Current working-tree object-member prefix selection, dispatch, property/method
sequencing, separators and body iteration have been linked to attributed rules.
The native branch is removed. Both backend builds are running; runtime conformance
and regressions are unverified. Static authority checks pass. The results below
cover the preceding frozen member-name revision, not these new body changes.

Object-type member-name recognition now uses attributed rules for computed,
quoted, numeric and identifier names. The corrected candidate preserves all
449 baseline classifications. Of 397 complete AST comparisons, 394 match and
three retain existing mismatches. All 72 Oxc backend acceptance discrepancies
and four execution failures remain; neither is exempted or called passing.
All 212 AST fixture outputs remain exact. Two HIR invalid-input consumed-event
counters differ; classifications, codes and offsets remain unchanged. All 121
external ASTs, 239 expression probes (176 AST matches), and 212 prefix-invariance
checks pass. The 454-case parameter probe retains 253 AST matches and its
164 reference acceptance discrepancies.

The 132 captured build-source hashes match after validation. The frozen
133-source snapshot additionally includes an unwired member-rule library.
Four focused source-head tests pass; the attributed prefix/member/body rules
have not been linked or executed. Linux ASan head and member capacity checks
are running on this snapshot. The native member loop, head dispatch and ordinary
property/method body remain in production. Full migration remains incomplete.

Type-parameter modifier, name, constraint, default and group sequencing now compile
from attributed grammar. The reusable no-line trivia grammar controls modifier
lookahead. On 454 cases (449 distinct sources), all 253 complete AST comparisons
match. TypeScript-reference backend acceptance discrepancies remain 164; Oxc
backend discrepancies fall from 220 to 42 on the same cases (178 fixed, zero
introduced). There are 61 reference disagreements and no execution failures.
These oracle reports remain failing. Unicode separator failures expose the
existing identifier/sparse-cursor dependency; no byte exceptions were added.

All 212 AST fixture outputs remain exact. Two HIR invalid-input consumed-event
counters differ; error codes and offsets are unchanged. All 121 external AST
trees and all 212 prefix-invariance checks pass. The two local modifier-head
tests pass. All 132 source hashes match the successful build manifest. Current
Linux ASan head (two tests) and independent-capacity (one test, 258 independent
node/text settings) checks passed from an immutable snapshot with all 132 source
hashes postchecked. This snapshot predates member-name changes. Its full
44-module suite is still running. The older Linux run below covers the frozen callable
revision, not this type-parameter revision. No current performance measurement
or full-migration result exists.

The native callable parameter loop and return body are removed. Attributed
rules now handle names, pattern/type-parameter children, optional/rest markers,
parameters and return/omission control. Those children and primary disambiguation
remain native. On 145 programs, all 80 complete AST comparisons match, AST/HIR
acceptance agrees for every case, and execution failures fall from seven to zero.
The five previously verifier-failing cases accepted by both references remain
accepted. IR verification preserves syntax without semantic accessor arity rules;
parameter operand types, flag combinations and prefix/return structure stay checked.
Two targeted IR tests and both legacy IR/IR-builder regression tests pass; the
two targeted tests also pass under Linux ASan with 131 source hashes postchecked.

Oxc acceptance discrepancies fall from 92 to 40 (52 fixed, zero introduced).
TypeScript-reference discrepancies fall from 118 to 70; 23 programs disagree
between references. No failing case or AST field is exempted. All 212 fixture
classifications are correct and valid AST/HIR outputs are unchanged, but strict
regression checks retain two AST and five HIR invalid-diagnostic differences.
One is an open diagnostic-anchor bug for reserved parameter names; the raw
reports remain failing. All 121 external AST trees match. All 239 type-expression
probes pass (176 AST matches), and the mapped probe preserves its 199 AST matches
and oracle differences. All 212 one-megabyte prefix-invariance checks pass.

All 131 source/package hashes match the successful pre-build manifest afterward.
The frozen callable Linux snapshot passed all 172 declarations across all 44
discovered frontend modules, serially and without omissions. All 131 source
hashes match afterward. Peak single-module RSS was 52,669,996 KiB. This pass
does not cover later type-parameter/member-name changes. Full migration and
current performance remain unverified.

Mapped-type head selection and body sequencing now compile from declarative
source/attribute rules. Native modifier, constraint, remapping and value parsing
is removed. The 211-program probe makes 199 complete AST comparisons, all matching,
fixing 48 absent-value field-presence errors. Two TypeScript-reference backend
acceptance discrepancies remain for a parameter named this. Oxc has two frontend
discrepancies for the numeric computed-property source, whose complete AST matches
TypeScript. Four old Oxc discrepancies are fixed and two numeric discrepancies
are introduced; neither oracle report is exempted or reported as passing.
The potential pinned Oxc disambiguation bug is recorded in the project pad.

All 212 AST/HIR fixture outputs remain exact; all 121 external AST trees match.
The 239 type-expression probes pass (176 complete AST matches), while the tuple
probe retains its one nullable-rest AST discrepancy and reference differences.
All 212 one-megabyte source-prefix invariance checks pass. All 130 source/package
hashes match after validation. The standalone mapped-head test passes. The frozen mapped Linux capacity ASan test passed 129 paired node/text capacity
settings (equal capacities 0 through 128); all 130 source hashes match afterward.
The older frozen predicate run completed all 170 declared tests across 43 modules
with all 127 source hashes matching afterward. These results do not establish
current callable Linux coverage; current timing remains outstanding.

The native tuple element loop is removed. An attributed separated fold handles
elements and wrappers; label selection composes identifier/trivia grammar and
rest recognition requires contiguous source dots. On 125 programs, Oxc backend
acceptance discrepancies fall from 102 to zero. TypeScript-reference acceptance
discrepancies fall from 122 to 20, all ten programs where the references differ.
The probe makes 101 complete AST comparisons: 100 match and one differs. The
unresolved AST difference is: rest with postfix
nullable syntax produces an optional child where the reference requires a
JSDoc nullable node. This is retained as a failing comparison, not exempted.

Three fixtures (mixed labels, multiple rests, required-after-optional) moved
unchanged into positive coverage after independent Oxc acceptance and complete
candidate/reference AST proof. All 212 candidate classifications are correct.
The baseline comparison retains six AST mode differences and three HIR output
differences, all belonging to those transitions. All 121 external AST trees match;
239 type-expression probes still pass with 176 exact ASTs. All 212 source-size
checks preserve full ASTs or correctly shifted rejection coordinates after a
1 MiB whitespace prefix. All 129 source/package hashes match after validation.

Two dedicated label ASan tests passed on the preceding label snapshot, before
the contiguous rest goal addition. This is not current complete tuple validation.
The older predicate snapshot continues its 43-module Linux run; at last
observation 109 tests in 22 modules passed. Current full Linux coverage and
performance measurement are outstanding. Native atomic/object/callable and
wider JS/TS/JSX paths remain.

The current working revision compiles infer, type prefix/postfix operators,
intersection/union, and conditional control from attributed grammar. Native
atomic types, callable syntax, and wider JavaScript/TS/JSX parsing remain.
Predicate entry and marker recognition now compile from attributed grammar;
output actions receive grammar-derived this classification and check structure. This is a partial migration.

Index-signature structure now also compiles from attributed grammar; its native
body is removed. Both backend builds preserve all 212 fixture outputs and 118
external ASTs. All 239 type-expression probes pass (176 exact ASTs). Its new
167-program matrix retains the preceding 62 TypeScript-reference and 112 Oxc
backend discrepancies, with 105 exact ASTs and no new or runtime failures.
Thirty-one cases disagree between references. These failures remain unresolved;
current index-revision Linux coverage and timing are outstanding. The earlier
predicate revision is running Linux module coverage separately.

Predicate migration validation preserves all 212 AST/HIR fixture outputs and
118 external AST trees. The new 181-program predicate matrix has 41 exact ASTs,
70 TypeScript-reference backend discrepancies and 98 Oxc discrepancies, all
unchanged from the preceding revision; 14 programs disagree between references.
These failures remain unresolved. A frozen 127-source/package Linux copy is
running all 43 discovered test modules serially; coverage is not yet complete.

Current local validation covers 239 type-expression probes across AST/HIR and
176 exact AST comparisons, with no TypeScript-reference or runtime failures.
The independent pinned Oxc check fails: two programs, infer-await in an async
function and infer-yield in a generator, disagree across both backends (four
backend discrepancies). These remain unresolved; no exception is applied.
All 212 fixture classifications are correct for the candidate. Compared with
the older literal revision, the only changed fixture is the corrected positive
infer-outside-conditional case: two AST output differences and one HIR output
difference are retained. Passing these checks does not establish full migration.

Linux coverage for this revision is outstanding. A preceding aggregate suite
was killed by a verified host OOM during compilation; this is reported in the
coil-bugs pad, with kernel evidence preserved. Earlier dedicated keyword tests
passed four tests under ASan and four under optimized ASan; the earlier capacity
sweep passed one test. Those results do not count as current whole-suite coverage.

The preceding readonly correction completed 169 Linux tests, one capacity
sanitizer test and two readonly-contract sanitizer tests. Its reports retain
410 Oxc backend acceptance discrepancies and 842 TypeScript discrepancies;
those are historical results rather than current revision measurements.

Latest measured frozen literal/import revision: **JS -13.59%, TS -15.58%,
TSX -27.45% throughput versus Oxc**. Nine alternating paired samples use the
unchanged original sources and full-tree hashes, 1,000 rounds, 20 warmups and
generic CPU. All 128 files in the immutable build copy match its manifest;
the recorded two-package workspace is used for optimized builds. The newer
type-expression changes are outside that snapshot and remain untimed. Full
migration, parity and the 50% target are not achieved.

The measured literal-type revision supplies
Number/BigInt/String categories through a generated lexical goal and boolean
categories through attributed word rules, constructs literal wrappers explicitly,
and removes the runtime source-byte literal-type classifier. All 192 probes pass
both backends with 174 exact AST comparisons, fixing 12 preceding-backend
acceptance failures for leading-dot numbers in six contexts. All 212 AST/HIR
regressions, 117 external trees, 915 word and 393 negative probes match. Query
and import probes retain their existing discrepancies. The literal-capacity
sanitizer sweep passes all node/text capacities from 0 through 128, and the fresh
Linux full suite passes all 169 tests. All 128 staged files match after validation.
The optimized checker matches all 212 ordinary outputs exactly.

Independent Oxc checks expose oracle-policy differences, not universal passes:
the 104-source import probe has 11 TypeScript/Oxc acceptance disagreements and
22 frontend/Oxc discrepancies; the literal probe has one disagreement/two
frontend discrepancies for a strict type string containing `\8`. Non-string
import arguments match Oxc's rejection and the existing invalid fixture, while
TypeScript's syntax parser accepts them. The planned broadening is stopped;
no fixture or failing case is removed or exempted.

Further unmeasured work moves negative numeric literal types into an attributed
rule with a generated Number/BigInt lexer category. Its 393-source probe passes
both backends with 380 complete AST comparisons and no runtime failures. All
212 AST and HIR regressions remain exact; all 117 external oracle trees match.
Three numeric lexer sanitizer tests pass normally and under optimized builds.
The fresh combined Linux frontend suite passes all 169 tests in the separate
negative-stage workspace. Its 127 source/package/entry files are hashed from
the archived Linux snapshot. This does not establish full migration or current
performance.

Import-type control and attribute options now use attributed rules. The expanded
104-source probe reduces backend acceptance discrepancies from 24 to 8, with
72 exact AST comparisons and no AST/runtime failures. Four programs still fail
in both backends: two Unicode line-separator cases and two non-string import
arguments. The harness remains failing and retains every discrepancy. String
and assignment-expression children are still native. All 212 AST/HIR regression
outputs, 117 external trees, 915 word probes and 393 negative-literal probes
remain exact; the query probe retains its same 16 discrepancies and 84 exact
trees. All 127 staged source/package/entry files match and stayed unchanged
during the corrected builds. Its separate Linux validation passes 169 frontend
tests, 12 AST sanitizer tests and one buffer-capacity sanitizer test. This
revision by itself was untimed; it is included in the latest measured
literal/import snapshot and does not complete migration.

The earlier query migration replaced native query/entity/argument control
with attributed rules, including grammar-selected query-head ThisExpression and
shared no-line type-argument eligibility for queries, ordinary references and
the native import child. All 915 word probes still pass with 300 exact AST
comparisons. The expanded 230-source query/gap probe has 84 exact AST comparisons,
no AST differences and no runtime failures; 16 acceptance discrepancies remain
for Unicode LS/PS cursor/ASI behavior. All 212 AST/HIR regressions and 117 external
AST comparisons preserve the preceding frozen outputs. These query changes
are included in the latest measured literal/import snapshot. At that earlier
checkpoint, import bodies, other type rules and the broader frontend remained
native.

The following describes the earlier measured type-word/alias snapshot.

Current type-word/alias work moves identifier extent, keyword-value spelling,
qualified-name tails, array/indexed suffixes, alias-only keyword alternatives
and abstract-constructor lookahead into generated grammar. Intrinsic keyword
handling follows the alias-root category instead of a global primitive rule.
All 915 independent probes pass in both backends, with 300 exact AST comparisons
and no runtime failures. The previous binaries had 1,204 acceptance discrepancies
and eight timeouts on the same 891-source subset; the raw report is retained.

Linux passes all 166 frontend tests, 12 AST sanitizer tests and three lexical/alias
sanitizer tests in normal/release O3 builds. All 125 staged source/package/benchmark
entry files match the final manifest. Linux uses an explicitly archived isolated
two-package workspace; the actual macOS root manifest remains unchanged. Four
missing bindings in a test-only backend were caught and fixed by the full suite.
The prebuild/final manifest difference records that test-only correction; all
production sources stayed unchanged during the optimized builds.

The 212 regression fixtures preserve all 75 full JSON outputs and diagnostics.
One summary gains an explicit TypeReference node (112 to 113); two invalid HIR
cases stop earlier at the same error/offset. Enlarged-source checks retain the
same summary difference. Optimized output matches the ordinary build on all
212 fixtures. The external oracle still matches 117 trees with the pinned
reference exceptions kept separate. The 121-source envelope probe STILL has
32 acceptance discrepancies and 15 old AST differences.

For that earlier snapshot, throughput versus Oxc was **JS -13.24%, TS -15.24%, TSX -27.50%**. All three
have lower throughput, and this is a regression from the preceding version.
Nine alternating paired samples use identical original sources/full-tree hashes
and generic CPU targets. Artifacts use `type-word-alias-*` under
`target/generic-parser-migration`. Native primary/prefix/query/infer/callable/
object/tuple types, other JS/TS syntax and sparse input/cursor paths remain.
Output-tier lexical/new-expression decisions also remain migration debt. Full
migration, parity and the 50% target are not achieved.

The following describes the preceding measured type-operator version.

Current type-operator work replaces native union/intersection loops with one
attributed rule and routes three nested import/query/reference argument lists
through the shared separated-list grammar. The generic core adds closed nested
sequence producers with explicit typed failure values and local capture scopes.
All 150 core tests, 130 attributed negative cases and three new sanitizer tests
in normal/release O3 configurations pass. The surrounding type parser remains
native. All 101 expanded operator probes pass in both outputs, with 73 exact
AST comparisons. The preceding binary has 36 backend acceptance discrepancies
on these same sources; a declarative constituent restriction fixes them. The
90 nested-context probes pass with 60 exact AST checks.
All 212 initial AST regressions remain exact. Eighteen HIR invalid-input event
counts stop earlier, with unchanged error codes and offsets; these differences
remain in the raw report. Enlarged-source regressions preserve all 212 outputs,
and 117 external AST trees match. The wider 121-source envelope probe still has
32 acceptance discrepancies and 15 old AST differences. Final Linux validation
passes 163 frontend tests and 12 AST sanitizer tests. Optimized AST preserves
all 212 regression outputs; 119 staged source/package hashes match 122 frozen
files including three local benchmark entries. Measured throughput versus Oxc
is **JS -12.03%, TS -6.55%, TSX -22.91%**, using nine alternating paired samples
and the identical original sources/full-tree hashes. Artifacts use
`type-operators-indexed-*`. Full migration and the 50% target remain unmet.

The following describes the preceding measured type-list version.

Current type-list work removes the specialized type-argument list emitter.
Arrays, objects and type-argument lists now share an attributed list template
with a declared minimum count, trailing separator policy and child rule.
The actual child type parser remains native. All 48 new external-oracle probes
pass in both outputs, with 41 exact AST comparisons. An unrelated bracketed
list grammar passes two ASan tests normally and at release O3. All 212 ordinary
AST/HIR/enlarged-source regression comparisons preserve their outputs, and
117 external trees match. Existing type-envelope acceptance/tree failures remain
unchanged. All 163 Linux frontend tests pass, and optimized AST output preserves
all 212 regressions. All 117 staged parser source/package hashes match the
frozen 120-file manifest. Measured throughput versus Oxc is **JS -12.13%,
TS -6.06%, TSX -22.69%** with nine alternating paired samples and identical
historical input/full-tree hashes. Artifacts use type-list-*. Full migration
and the 50% target remain unmet.

The following describes the preceding measured type-envelope version.

Current type-envelope work replaces the native type-argument eligibility event
scanner with generated PEG rules for nesting, comments, quoted strings,
templates, follow terminals, complete follow words, and EOF. This is lexical
lookahead only: the actual TypeScript type parser remains native. It is not a
completed frontend migration.

The 121-source type-envelope probe has 32 backend acceptance discrepancies
(previous binary: 72) and 15 exact AST differences, all unchanged from the old
binary. Invalid instantiation property access and a valid comparison beginning
with <= remain exposed. The 450-source marker probe still has 220 acceptance
discrepancies and one old AST difference. No cases are skipped.

All 212 ordinary AST, HIR, enlarged-source, and optimized AST regression
comparisons pass. Four new lexical-envelope tests pass Linux ASan both normally
and at release O3. Full-suite Linux validation is still compiling. Current throughput relative to
Oxc is **JS -12.51%, TS -6.32%, TSX -23.09%**, using nine alternating paired
samples with identical historical sources/full-tree hashes and generic CPU
targets. Artifacts for this partial version use type-envelope-*.

The following describes the preceding measured marker-gap version.

Current marker-gap work adds the missing non-null `!` no-line constraint to
the attributed postfix probe. It matches the exact operand-end/marker-start
span with the shared trivia grammar, without consulting native line flags.
LF/CR and comment-newline cases now begin a separate logical-not statement;
no-gap non-null assertions retain their AST behavior. Unicode cursor/ASI
limitations still prevent some complete programs from parsing.

Linux passes all 157 frontend tests and 12 AST sanitizer tests, including a
structural two-statement regression. Its 114 parser source/package hashes match
the frozen source manifest. The core is unchanged from its 147-test validation.
AST, HIR, optimized AST and enlarged-source comparisons each preserve all
212 regression outputs. External reference checks still match 117 trees with
the pre-existing reference exceptions reported separately.

The 450-source marker/gap probe remains failing: 220 backend acceptance
discrepancies versus 262 in the old binary on those same sources. One unchanged
optional-call/type-instantiation AST discrepancy remains among 256 comparisons.
No probe cases are skipped. Other keyword/member/private gates remain failing.
Type-argument eligibility, primary/Pratt, other statement/type/JSX/class
strategies and sparse classification/cursor still require migration.

Current throughput versus Oxc: **JS -11.92%, TS -6.71%, TSX -22.96%**. All
modes have lower throughput. Nine alternating paired samples use the original
input/full-tree hashes and generic CPU targets. Artifacts use `marker-gap-*`
under `target/generic-parser-migration`. Full migration and 50% target are unmet.

The following describes the preceding measured update-gap version.

Current update-gap work replaces native postfix-update line-break/adjacency
decisions and update/non-null marker consumption with attributed rules.
The restricted trivia goal composes existing Unicode whitespace, source
character and comment grammar; it rejects all four line terminators even
inside comments. Optional-chain update restrictions use the chain's explicit
attribute. Operator spellings and child-link arities are grammar data.
Type-argument eligibility, primary/Pratt and other syntax strategies plus the
sparse classifier/cursor remain native. Non-null marker selection still has a
separately verified newline bug; generic consumption alone does not fix it.

Linux passes all 156 frontend tests, 22 lexical ASan tests in normal and release
O3 configurations, and five strict cursor ASan tests (24 source probes). All
114 parser source/package files match the frozen Linux snapshot. The unchanged
core retains the preceding version's 147-test and negative-gate validation.
AST, HIR, optimized AST and enlarged-source regressions each preserve all
212 outputs. The external oracle matches 117 trees with existing reference
exceptions reported separately; symbolic-prefix probes still pass.

The expanded 348-source gap/update probe remains failing: 148 backend acceptance
discrepancies and one old optional-call/type-instantiation AST discrepancy
among 233 tree comparisons. Eighteen backend discrepancies are fixed versus
the preceding binary, with no newly introduced discrepancies in this probe.
Unicode trivia/cursor and non-null newline cases remain explicitly tested.

Previous measured throughput versus Oxc: **JS -14.63%, TS -9.87%, TSX -23.90%**. All
three have lower throughput. Nine alternating paired samples use identical
historical inputs/full-tree hashes, generic CPU targets and pinned binaries.
Artifacts use `update-gap-*` under `target/generic-parser-migration`.
Full migration and the 50% target are not achieved.

The following describes the preceding measured postfix-fold version.

Current postfix-fold work replaces the native postfix loop and form-table
selection with attributed probe/step rules and a typed accumulator. Generic
read-only record projection carries value, optional-chain state and next-rule
attributes; the core has no knowledge of that record shape or language.
Update line-break and type-argument lookahead remain explicit legacy child
links, as do the surrounding primary/Pratt and other syntax strategies.

Non-empty terminated statements now sequence expression and terminator through
generic health checks. This fixes the keyword sanitizer failure: a failed
return child no longer consumes its semicolon. All four cursor ASan tests
pass. The core passes 147 Linux tests and 11 fold ASan tests in both normal and
release O3 builds. Negative checks reject 33 invalid grammars, 121 attributed
sequences and 18 lexer declarations with asserted diagnostics.

The new 200-source postfix probe matches acceptance in both outputs; 184 of
185 full AST comparisons match. An existing optional-call/type-instantiation
tree discrepancy remains, byte-identical to the preceding binary. The grammar
now distinguishes non-null `!` from inequality operators, fixing two previously
incorrect `!=`/`!==` trees. All 212 AST regressions match. HIR has one retained
invalid-input cursor correction for `++1;`: error and offset unchanged, consumed
events 3/4 instead of 4/4. Reference and enlarged-source checks still pass.
Final-boundary Linux passes all 151 frontend tests; optimized AST preserves
all 212 regression outputs. The cursor ASan build covers the record/statement
changes before the final inequality spelling guard; final-boundary normal
tests and independent syntax/tree probes cover that guard.

Previous measured throughput versus Oxc is **JS -11.92%, TS -5.79%, TSX -22.69%**:
all three have lower throughput. Nine alternating paired samples use identical
historical source/full-tree hashes, generic CPU targets and pinned binaries.
This is a measured regression, not performance parity. Artifacts use
`postfix-fold-*` under `target/generic-parser-migration`. Full migration and
the 50% performance target remain unmet.

The following describes the preceding measured keyword-prefix version.

Current keyword-prefix work replaces manual word-end scanning, keyword
comparison and cursor advancement inside the prefix body with a generated
name-token match, exact keyword-span grammar, generic span commitment, operand
rules and a separate meta-property rule. AST/HIR share pure construction
actions with no source/cursor capabilities. Legacy primary selection and
expression categories/precedence remain specialized; this change preserves
existing behavior rather than establishing complete keyword semantics.

All 212 preceding AST and HIR comparisons match exactly, as do 212 enlarged
source comparisons. The 146 symbolic prefix/group probes still pass, with
109 exact trees. The independent oracle still matches 117 trees with existing
reference exceptions reported separately. A new 108-source keyword probe
remains failing with 26 reference discrepancies: 22 acceptance differences
also present in the preceding binary, and four complete-tree differences
whose output matches that binary byte for byte. Eight Node module-check/ESTree
disagreements remain separately visible; the original Function-context results
are preserved too. Constructor/member binding, keyword
exponentiation, contextual/empty/delegated/newline yield and private-delete
semantics require further work. No probe cases are skipped. Linux passes 150
frontend tests, and optimized AST preserves all 212 regression comparisons.
The failed-child sanitizer run passed its three preceding tests but the new
keyword test used the wrong expected diagnostic code for two meta-property
cases. CLI checks confirmed the correct code, offset and cursor. The test now
asserts each diagnostic explicitly; the corrected run exposed the parent-rule
semicolon-consumption bug described above. Its terminal failure is preserved.

Previous measured throughput versus Oxc: **JS +5.96%, TS +2.95%, TSX -14.01%**, with nine
alternating paired samples, identical historical input/tree hashes and generic
CPU targets. Artifacts use `keyword-grammar-*` under
`target/generic-parser-migration`. Full migration and the 50% target are not met.

The following describes the preceding measured symbolic-prefix/group version.

Current prefix/group work moves symbolic prefix spelling, update adjacency,
operand sequencing and target-kind constraints into attributed grammar.
Parenthesized group bodies also use generic terminal and child sequencing.
Primary dispatch still selects these rules through the legacy form table;
keyword prefix parsing and the surrounding Pratt loop remain specialized.
All 146 independent prefix/group syntax probes pass for AST and HIR, with 109
complete AST comparisons. Three Node Function/ESTree syntax disagreements are
retained separately: call-expression update targets reject according to the
simple-target early-error rule. The original Node-only report is preserved.
All 212 preceding AST comparisons and enlarged-source comparisons match.
HIR has one explicit invalid-input counter change: `!()` leaves its closing
parenthesis unconsumed after child failure (events 2/3 instead of 3/3), with
unchanged error code and offset. This difference is retained in the exact
comparison report. The independent oracle still matches 117 exact trees, with
the existing reference exceptions reported separately. Linux passes all 150
frontend tests and three failed-child cursor ASan tests. The unchanged core
retains the preceding version's 144-test validation. Optimized AST output
preserves all 212 regression comparisons.

Previous measured throughput versus Oxc: **JS +4.25%, TS +1.54%, TSX -14.21%**, using
nine alternating paired samples, identical historical source/tree hashes,
generic CPU targets and pinned compiler/Oxc binaries. Source manifests,
archive, build proof, validation and measurements use `prefix-grammar-*`
under `target/generic-parser-migration`. The member probe still has 140 backend
failures and the private-operator probe still has eight. These failing gates
are retained; the 50% performance target and complete migration are not met.

The following describes the preceding measured name-scope/class-body version.

Current work adds a language-independent namespace/scope binding engine and
grammar annotations for private declarations/references and forbidden-name
policy. Canonical name storage has no cursor or recognition capabilities.
Class-body iteration now compiles from attributed grammar; class headers and
member strategies remain specialized. The core passes 144 Linux tests, and
the class-body version preserves all 212 preceding AST and 212 HIR fixture
outputs exactly. Linux passes 147 frontend tests; two cursor tests and 11 AST
lifecycle tests pass ASan, including newly added class-failure and scope-cleanup
coverage. Optimized AST and enlarged-source comparisons each preserve all
212 outputs. The independent oracle matches 117 trees, with two pinned reference
rejections and one pre-existing upstream discrepancy reported separately.
These changes are not a completed migration.

The 88-source private-name probe still fails eight backend checks: two valid
private brand-check forms reject, while two invalid private-delete forms
accept, in both AST and HIR. These remain failing assertions, not exemptions.
The private scope failures in the preceding member probe are corrected by
semantic binding. Unicode trivia and remaining native recognition still
prevent completion.

Previous measured throughput versus Oxc: **JS +5.73%, TS +2.95%, TSX -13.95%**.
Nine alternating paired samples use identical historical source/tree hashes,
generic CPU targets and pinned compiler/Oxc binaries. Proof, source manifests,
archive, validation and measurements use the `name-scopes-body-*` artifact
prefix under `target/generic-parser-migration`. The 50% target is not met.

The following describes the preceding measured postfix version, not timing
of the current name-scope/class-body edits.

Previous postfix migration: member-name extents now use a generated lexical
goal and generic span commitment; private names are one lexical token. Member,
computed, optional-member, spread and tagged-template sequencing now use
attributed rules. HIR name queries read stored name spans without invoking an
identifier parser. Tagged mode is an explicit construction attribute and the
hidden output-state field is removed. Linux passes 136 frontend tests. Four
focused tests pass ASan in normal and release O3 configurations, and six
failed-child cursor cases pass ASan. All 212 preceding AST/HIR comparisons
match exactly; ordinary/optimized/source-marker AST checks also pass at both
regular and enlarged source sizes. Ordinary/optimized external-oracle checks
pass 117 exact trees with the established pins reported separately. The 69
identifier and 168 completion probes pass. Core sources are unchanged from
the preceding version's 133-test/117-negative-case validation.

The expanded 289-source postfix probe retains 146 backend failures across 73
sources: 70 Unicode-trivia rejections and three missing private-name scope
checks. The preceding binary has 168 failures. Nine invalid private-name gap
sources now reject, and five valid grouped HIR accesses now accept. Removing
the output query's cursor mutation also exposes one new HIR acceptance failure
for grouped private access outside a declaring class; AST already accepted it.
That failure is retained and needs proper private-name scope validation.
Of 189 AST comparisons, two pin the known upstream cooked-value defect; three
optional-private sources have pinned upstream syntax rejections. The shared
identifier library still contains a conservative high-byte boundary guard
needed by sparse input consumption. It must be removed with proper lexical
cursor replacement, rather than patched with byte exceptions. The JS/TS
template harnesses retain their previous three failing sources. The 18
original HIR fixture counter differences remain; three additional malformed
computed probes now leave their closing bracket unconsumed after child failure,
preserving error codes/offsets. The six-case cursor regression verifies this.

Previous measured throughput versus Oxc: **JS +3.85%, TS +1.60%, TSX -14.19%**, with nine
alternating paired samples, identical inputs and generic CPU targets. Complete
measurements/build proof use the `postfix-grammar-*` artifact prefix. These are
measurements of an intermediate frontend with substantial specialized parsing
and failing independent integration gates.

The following describes the preceding measured template-fold version.
Both JavaScript and TypeScript template interpolation now use
the same attributed `fold-until` grammar. The core passes eight fold ASan tests
in normal and release O3 configurations, 133 total tests and 117 negative grammar
cases. Linux passes 131 frontend tests and the four failed-template cursor
cases under ASan. Child expression/type productions,
the sparse classifier and the other specialized strategies remain. These edits
measure **JS +3.72%, TS +2.78%, TSX -21.27% throughput versus Oxc**, with nine
alternating paired samples on the unchanged workloads and generic CPU target.
Measurements and provenance use the `template-fold-*` artifact prefix.

All 212 preceding AST and HIR outputs/diagnostics match exactly. Ordinary,
optimized and source-marker checkers each match 212 regular and enlarged AST
fixtures; ordinary and optimized checkers pass the external oracle's 117 exact
comparisons with its pinned discrepancies reported separately. All 69 identifier
and 168 completion probes pass. The 555 JavaScript template probes retain the
two known failing comment sources. A new 187-case TypeScript template-type
harness has 186 complete AST matches and one failing source involving U+2028
inside a substitution, rejected by both this and the preceding binary. These
harnesses remain nonzero; no failures have been excluded. The 18 original HIR
baseline consumed-event counter differences also remain, with valid IR, error
codes and source offsets unchanged.

The preceding template lexical-goal version introduced generic generated lexical goals for
JavaScript template and TypeScript template-type heads and continuations,
including explicit tagged versus untagged escape rules. Interpolation control
flow was still native in that version. Its 212 AST fixture comparisons pass, but the
exact HIR gate has three additional consumed-event counter differences (18
relative to the original baseline). The new independent template integration
harness still fails on two valid comment-in-interpolation sources in both
outputs. The full migration remains in progress.

This version measures **JS +3.49%, TS +3.94%, TSX -20.59% throughput versus
Oxc**, using nine alternating paired samples, identical inputs and generic CPU
targets. Full measurements and build hashes are in
`target/generic-parser-migration/template-lexical-goals-vs-oxc.json` and
`template-lexical-goals-build-proof.json`. Linux passes 125 core tests, 131
frontend tests and 105 negative grammar cases. ASan passes 3 token-capture,
28 attributed-sequence and 6 span-commit tests; the first two groups also pass
with release O3. Seven lexical-goal tests, 5,278 independent template-prefix
comparisons and four failed-template cursor cases also pass under ASan.

Ordinary, optimized and alternate-source-marker checkers match all 212 regular
and enlarged-source AST fixtures. Ordinary and optimized checkers pass 117
external AST comparisons, with the oracle's two pinned rejections and one
pinned cooked-value discrepancy reported separately. The 555-case template
harness remains failed on the two comment sources above (four backend
failures). It compares 528 accepted ASTs, including 16 narrowly pinned upstream
cooked-value discrepancies; every other field remains exact. The 69 identifier
and 168 source-completion probes pass. No failing cases have been removed and
the HIR comparator still exits nonzero on its counter differences. Later
sections describe historical intermediate versions.

Identifier recognition now calls a generated lexical goal through the generic
source-position cursor. Its handwritten continuation loop and ASCII bypass
have been removed. Word extents now use a composed identifier/number goal from
reusable rule data. Native word-end loops and compact-tape length annotations
have been removed too. The initial sparse event pipeline and other lexical
paths remain legacy code. The full parser migration remains incomplete.

Production AST parsing now has one parser and cursor for every supported source
size. The obsolete compact parser/cursor modules and 20-bit mask option have
been removed. The event-aware operator parser remains a test-only reference.
The parser-tape path supports the full 29-bit range. Linux passes all 109
frontend tests and ASan tape comparisons at every buffer prefix, including
offsets above 1 MiB and near the position limit. All 212 regression fixtures
also match the preceding stage when moved beyond the former 1 MiB branch.
This unifies the input representation; the classifier remains specialized.

The syntax compiler now uses cursor markers instead of reading event-index and
event-count fields. `input-mark` saves the current marker, `input-shift` moves
by input items with bounds clamping, `input-end?` tests EOF, and `input-first?`
tests whether a prior item exists. `input-item` reads at a valid marker and
`input-seek` restores it. Markers are ordered handles, not consecutive integers;
leading trivia can put the first marker above zero. The array adapter still
uses physical indices privately. Output drivers still contain event bookkeeping.

A test-only adapter supplies canonical source offsets as markers and rejects
offsets inside tokens as item handles. It matches all 212 regular fixtures and
all 212 fixtures with a 1 MiB prefix, and passes 117 exact external AST checks.
Its gap traversal and saved-position probe passes under ASan. This verifies an
alternate marker representation, not replacement of the sparse lexer. The final
Linux frontend suite passes 110 tests including the new marker probe.

Top-level statement repetition comes from `value-rules/program` and generic
committed repetition. The initial program-repetition stage used `each-until-end`;
the source-completion stage adds a generated stopping predicate and actual EOF
validation. AST, HIR and independent tree output actions
initialize state and construct results; their native statement loops have been
removed. EOF, mandatory source-position progress and error propagation belong
to the generic attributed compiler. At the program-repetition stage, Linux passed
99 core tests, 110 frontend tests and seven repetition tests with ASan; all 68
malformed attributed sequence cases rejected. Other output-side parsing and
specialized strategies remain.

Block and function-body repetition now uses the same generic loop, with a
declared closing-prefix test and closing terminal. The native loop in the block
adapter is removed. Linux passes 105 core tests, 111 frontend tests and 13 generic
repetition tests under ASan; all 78 malformed attributed grammars reject. A
separate ASan regression verifies three failed HIR children leave closing braces
unconsumed. Those cases retain their error codes and offsets but change consumed
event counters. There are now 15 counter differences from the original HIR
baseline, including these three changes; the exact diagnostic gate remains
unresolved. Valid HIR output and all 212 baseline AST outputs match.

Switch clause-body repetition now uses a restricted nonconsuming predicate and
the same generic loop. Its stopping recognizer composes the shared IdentifierPart
rules with clause keywords and the closing delimiter from the declarations.
Parser calls and constructors are forbidden in repetition predicates, including
unselected branches. Linux passes 110 core tests, 113 frontend tests, 18 repetition
ASan tests and 16 lexical ASan tests; all 90 malformed attributed grammars reject.
AST/HIR each match 212 preceding-stage outputs with no new diagnostic differences.
The 15 original-baseline HIR counter differences remain. Clause dispatch and
duplicate-default tracking are still native; the full switch migration is open.

Source-span recognition, endpoint extraction and commitment now come from the
attributed `value-rules/source-span` sequence. Its native recognizer-result
branching and event-advance loop are removed. The adapter retains output
construction and diagnostic formatting. Its temporary sparse-storage adapter
refuses to skip unrecognized bytes; gaps must match shared generated trivia.
This remains a legacy storage adapter, not completion of lexer replacement.

Program repetition now has a generic source-completion predicate, positioned
at the previous committed token end before trivia. It can recognize complete
trailing trivia even when the sparse classifier exposes records inside it.
The generated final rule requires shared trivia followed by actual source EOF
and commits that recognized span through the generic operation. Exhausting
sparse records alone cannot establish successful completion. Trailing
unterminated comments now reject across 12 final-token contexts. Valid trailing
comments such as `/*/*/` also accept through the grammar, without a native
check for their spelling. Interior overlapping-delimiter comments remain a
confirmed sparse-lexer bug, demonstrated in
`target/generic-parser-migration/source-completion-interior-comment-probe.json`.

The source-completion candidate matches 212 preceding-stage AST and HIR outputs
and diagnostics, 117 external AST comparisons, 69 broader Node acceptance
probes and 168 independent Node source-completion probes. Four completion ASan
tests and five output-free source-predicate ASan tests pass. Linux passes all 123 frontend tests. Ordinary and optimized checkers match all
212 regular/enlarged-source fixtures and 117 external AST comparisons; the
optimized completion harness also passes all 168 cases. The source-marker
backend matches all 212 regular and enlarged-source fixtures. Ninety-five
source/package hashes match the frozen manifest and Linux. At the source-completion stage, its 24 generic core
source/package files matched span-commit. A separate runtime
reproduction exposed a core bug in captured nonpositive syntax-error codes,
addressed in the forward-input stage below. Full migration remains open.

The forward-input candidate adds runtime positivity checks for captured required-
match error codes in the generic core. Both required-prefix producers reject
invalid configuration before recognition or construction, while optional misses
and unselected captured-code branches retain their behavior. All 122 core tests,
95 malformed-grammar checks and 28 attributed ASan tests pass. The original
reproduction also passes with the corrected failure expectations.

The syntax compiler no longer shifts backward through input storage. Block and
function span ends use cursor metadata; angle lookahead retains its preceding
byte while scanning forward. HIR construction's remaining direct event-array
read is removed. The source-marker parser binds traversal to a release-enabled
assertion against negative distances and matches all 212 regular and enlarged
fixtures. AST/HIR each match 212 preceding-stage outputs and diagnostics, and
117 external AST comparisons pass. This prepares a lexical cursor without
retained token history; it does not replace the sparse lexer. Linux passes all 123 frontend tests. The 28 attributed ASan tests also pass
with release `-O3`, and four completion plus five source-predicate ASan tests
pass. Ordinary and optimized AST checkers each match 117 external comparisons
and 212 regular/enlarged fixtures; 69 broader Node probes and 168 completion
probes agree. The optimized completion harness also passes all 168 cases. All
95 source/package hashes match the frozen manifest and Linux. Interior
overlapping comments still fail in both outputs; current evidence is in
`target/generic-parser-migration/forward-input-interior-comment-probe.json`.

The composed word goal now uses the generic compiler's `scope-rules` API to
isolate identifier and numeric helper names. This permits closed grammar
libraries to be linked without language-specific renaming code. At the earlier
scoping stage, Linux passed 92 core tests, 109 frontend tests and six composed-word tests under ASan.
All 33 malformed grammar cases rejected, including scope collisions and recursive
scoped grammars. AST and HIR each matched all 212 outputs of the preceding string
stage; 12 original-baseline invalid HIR counter differences remained at that stage.

The latest measured partial frontend (`forward-input`) has **3.73% higher
JavaScript throughput, 3.70% higher TypeScript throughput and 20.60% lower
TSX throughput than Oxc**, from nine alternating paired samples. Measurements
and binary/source provenance are in
`target/generic-parser-migration/forward-input-vs-oxc.json` and
`forward-input-build-proof.json`. These include generic runtime argument checks, forward-only syntax traversal,
complete generic source-span sequences, source-completion predicates,
actual EOF validation and generated trivia gap checks,
clause, block/body and top-level repetition,
cursor-marker traversal,
one AST parser/cursor,
scoped word/identifier goals,
declarative module string validation and removal of word-length annotations,
with remaining syntax still specialized. They do not
establish completed migration, preserved historical speed, or the 50% target.

The active requirement is to put every JS/TS parser path on a generic basis and
preserve its existing performance. A separate generic parser with examples does
not satisfy that requirement. Moving handwritten recognition into output actions
or renamed language adapters does not satisfy it either.

## Completion evidence

- Syntax decisions, contextual lookahead and output-independent validation must
  come from declarative language definitions compiled by reusable machinery.
  The core may implement parsing algorithms and optimizations; it must not know
  JavaScript constructs, language spellings, IR opcodes or fixture contents.
- AST and direct HIR output must share that grammar basis. Semantic construction
  and value decoding may differ, but cannot hide syntax recognition.
- The frontend unit suite, exact AST oracle, valid/invalid HIR fixtures and
  independent-tree output checks must pass. Any intentional correction to an
  existing bug needs its own regression test and a documented baseline change.
- Generated-grammar differentials, generic examples and core architecture checks
  must continue to pass. New operators need tests on unrelated grammars.
- Paired source-to-native-AST measurements must preserve JS, TS and TSX speed
  with matching CPU/compiler/LLVM settings. Do not infer performance from tests,
  use preparation-only timings, or reuse binaries after dependency changes.

## Current migration

`identifier_rules.coil` and `numeric_rules.coil` export quoted grammar vectors.
The identifier and word lexical goals compose these definitions through the
generic lexer compiler; the number-span recognizer uses the same numeric rules.
An independent qualified-name goal also reuses the identifier definitions.
All composed rules are validated by the generic compiler before generation.

The cursor's word-end, cached-word-end and previous-token-end operations obtain
word spans from the generated word goal. The cache stores grammar results.
Tape length hints no longer determine recognition, and the producer no longer
computes them. Position/kind/trivia records and the legacy sparse scan remain.

The shared numeric declaration now rejects legacy leading-zero spellings in
the module grammar. This corrects the pre-existing acceptance of `01.2`, which
both Node and the pinned TypeScript-ESTree parser reject. The language correction
is covered by lexer units and independent AST/HIR acceptance probes. Numeric
value conversion is separate from this lexical-span validation.

`identifier_lexer.coil` declares IdentifierName tokens through the generic
`define-lexer` API. Both plain ASCII and escaped/Unicode spellings are recognized
by generated grammar code. Token kinds distinguish plain spellings for decoding
and contextual-word handling; native tape metadata no longer bypasses name
recognition. The identifier grammar refuses invalid escape or UTF-8 suffix bytes
before the adapter can discard any interior tape events.

`identifier-probe-end!` performs nonconsuming source lookahead. A required name
reports mismatch and aligns the legacy tape to its recognized span. Optional
callers align only after choosing the name alternative. Numeric type literals,
numeric type binding keys and numeric class members now use the declared number
span grammar, rather than the identifier routine. Value decoding admits arbitrary
leading zeroes in braced escapes while checking the numeric bound before shifting.

These changes do not replace the tape, contextual syntax strategies, or
statement/type/JSX/Pratt parsing. The baseline HIR comparison
currently has 12 invalid-input event-count differences with identical error codes
and offsets; all valid fixture outputs match. This remains an unresolved exact
comparison gate. Resource failures from source-match adapters now retain their
resource code and absolute source offset, with AST/HIR regression tests.

`lexical_grammar.coil` now supplies generic prefix grammars for JS quoted spans,
JSX quoted attributes and numeric literals. `parser_generator.coil` uses a source-match adapter to advance
the existing event cursor after successful recognition and construct an output.
The adapter's suffix table classifies an already recognized span; it cannot
change syntax acceptance. The handwritten quoted-string, property-string and
numeric scanners were removed, as was the JSX raw-quoted-attribute scan loop.
Regexp literal boundaries now use that adapter too: pattern escapes, character
classes, flag uniqueness and the `u`/`v` exclusion are PEG rules in
`lexical_grammar.coil`. The old regexp scanner and its unused production-shape
descriptor were removed. This preserves the previous boundary contract; the
frontend's pre-existing lack of regexp pattern-syntax validation remains an open
correctness issue, recorded in the frontend pad.
Normal module quoted strings now use reusable `string_rules.coil` declarations
for escape syntax, code-point bounds, UTF-8 and line continuations. Malformed
strings fail output-free AST/HIR probes before construction. Linux validation
passes 109 frontend tests and 4,606 independent strict Node prefix comparisons
under AddressSanitizer. Production validation passes 117 exact external AST
comparisons, 212 baseline AST/diagnostic comparisons and 46 independent strict
JavaScript acceptance probes across AST/HIR. HIR retains 12 existing invalid-input
consumed-event diagnostic differences; valid outputs match. Template and JSX
handling and other production strategies remain
specialized. The current performance figures include this string migration.

`experiments.parser-generator.generator` compiles both CST and node-free prefix
recognition from the same operators. Node-free recognition checks start bounds,
tracks recursion limits and reports absolute ending offsets. Acyclic recognition
rules can inline into their callers so LLVM can discard unused diagnostic and
CST state; recursive and oversized rule graphs remain ordinary calls with depth
checks. Dependency analysis uses fixed points, and forced expansion has a size
budget so deeply shared grammars do not cause exponential compilation.

Historically, the first numeric migration regressed throughput by approximately 3–8%.
Bounded generic inlining, output-only decimal decoding and an explicit integer
alternative in the grammar recovered that loss on the original JS/TS workloads.
The expanded eleven-workload runs still fall below baseline on several workloads;
the performance gate fails. Full samples and hashes are retained in
`benchmarks/generic-parser-migration-progress.json`. Most production strategies
still need migration.

## Reproduction

The archived baseline, copied compiler installation, source snapshot and build
proof are under `target/generic-parser-migration`. The historical native binary
with SHA-256 `ad91c8e8b7b22cfa4c4e2d79904c88ec2b52a3fac4dfa284eaed4e6979029831`
was also found and preserved there as `historical-native-ast`; this is the exact
binary referenced by `benchmarks/native-ast-50-progress.json`.

`benchmarks/compare-generic-parser.mjs` compares baseline/candidate fixture ASTs
and invalid diagnostics before running alternating paired throughput samples.
It records source hashes, binary hashes, checksums and native AST JSON hashes.
In addition to the original JS/TS/TSX patterns, it measures string-heavy,
mixed-number, JSX-attribute, nested-conditional, regexp-heavy, hole/spread list, call/import and Unicode-identifier workloads.
The original patterns alone do not
exercise all migrated lexical paths. Its default performance gate requires a
candidate/baseline throughput ratio of at least 1.0 on every workload.
`tests/parser-generator/frontend-lexical-differential.mjs` adds generated literal
and property-name comparisons against the archived frontend. These are migration
evidence, not proof that the remaining specialized strategies are generic.
The regexp-heavy workload and `frontend-regexp-differential.mjs` exercise the
regexp migration. The latter compares complete AST/HIR outputs and invalid
diagnostics against archived binaries, and checks flag acceptance independently
with the local JavaScript engine.

## Open lexical correctness issues

The pre-migration checker rejects U+00A0 after a numeric literal and accepts raw
newlines inside a quoted string. Both were independently reproduced against
Node and recorded in the `react-hir-frontend` pad. The new quoted-string grammar
rejects raw CR/LF before output construction, confirmed through both production
backends. The nonbreaking-space input-pipeline issue remains open.

## Attributed sequences and remaining boundaries

`value_rules.coil` declares the conditional-expression sequence, including its
question mark, consequent, colon and alternate. The reusable
`value_sequence.coil` compiler supplies typed captures, child-rule calls and
construction points. AST and HIR conditional constructors now receive output
storage views and immutable positions; they have no source, parsing cursor or
parsing continuations. The tree output implements the same construction phases.
The child expression call still links to the specialized Pratt parser. This is
an explicit migration bridge, not a claim that expression parsing is generic.

The binary-expression child-call/construction sequence uses that compiler too.
Its output action now takes a completed right operand rather than a parsing
continuation. Operator recognition, precedence and associativity are still
selected by the legacy caller, and binary construction still receives the
legacy state view. Those boundaries remain to migrate.

Array/object list control now uses the same attributed compiler's `choose` and
`each-separated` operators. Opening terminals, prefix-selected child calls,
holes, separators, trailing policy, closing terminals and construction order
come from the grammar template. The old runtime list loop was removed from the
adapter. Element/property/spread calls still link to legacy parsers and list
constructors still receive legacy state. Type lists and other production strategies remain specialized.

At the list-control stage, strict comparison against the archived-source HIR checker found three
differences among 212 fixtures: `typescript-index-optional-key.ts`,
`incomplete-array-spread.ts` and `reserved-object-shorthand.ts`. The new sequences
stop earlier after a child fails, whereas the old actions continue consuming.
Error codes/offsets and all valid HIR text match. Two generated malformed-list
cases expose the same progress difference. Exact comparisons continue to fail;
no field has been normalized or exempted. `frontend-list-differential.mjs`
compares complete AST/HIR outputs and checks acceptance independently with
JavaScript's parser.

The audit includes output modules and runtime helpers, not just the file named
`parser_generator.coil`. Other action families still receive parsing
continuations or inspect source state. Those syntax decisions must also move
into grammar-owned control flow. The source-span and attributed-sequence
adapters are partial bridges; they are not the completed general frontend.

## Call argument migration checkpoint

Call arguments now use grammar-owned separated folds, prefix predicates and
constraints. Spread provenance and argument count are scalar attributes; the
outputs no longer scan argument lists to validate dynamic imports. Exact callee
spans are classified by a generic PEG rule, without AST/HIR node-kind checks.
Native ASan probes work without an AST arena or HIR builder and verify that
resource errors retain the immutable source offset. Child expressions/spreads,
other callee contexts and output storage still use legacy components.

The first 230-case independent module-parser corpus exposed a callee-context
regression: parenthesized import newly accepted, while baseline also accepted
parenthesized and optional-call imports incorrectly. The word-expression
adapter now invokes a grammar-owned reference-context guard before advancing
or constructing an identifier. Raw import must be followed by an argument-list
opener or import.meta. A reusable source-prefix predicate supplies lookahead;
no AST kind or output list is consulted. The broader corpus includes comments,
nested parentheses and all ECMAScript whitespace characters. Baseline and
candidate both still reject several valid Unicode-trivia forms; that lexer /
identifier bug is recorded in the frontend pad and retained in the corpus.
Exact invalid diagnostics also differ when the new rule rejects earlier.
No comparison field or failing case has been normalized or exempted.

The call-spans stage passes 61 generic and 87 frontend unit tests, 48 invalid
attributed definitions, 109 exact AST oracle fixtures and 381 generated literal
comparisons. These passing checks do not override the failing generated-call
corpus or the previously documented strict HIR differences. Source archives,
binary/compiler hashes and raw reports are under `target/generic-parser-migration`.

The import-context-final stage adds source-prefix lookahead to the generic
attributed compiler. It passes 63 generic and 89 frontend tests, 54 invalid
attributed definitions, 55 generic ASan tests and 11 frontend lexical ASan tests.
The prefix and exact source predicates share bounds and fatal resource handling.
Full syntax recognition and output capability migration remain incomplete.

The committed source-prefix form reports ordinary grammar failures at their
actual failure offset with the frontend expected-error code. This replaces the
initial current-word-position diagnostic in the contextual guard. Noncommitted
prefix predicates still return false without changing error state. Native
rebuilds and the exact diagnostic gate verify this behavior; no fixture-specific
error adjustment is added. The reusable compiler has 65 generic unit tests and
58 invalid attributed contracts at this stage.

The required-prefix stage preserves all 212 baseline AST fixture outputs and
invalid diagnostics before timing. It retains eight strict HIR event-progress
differences (all invalid, with matching codes and offsets). The 344-case call
corpus has no new independent acceptance mismatches and unchanged output for
valid accepted cases. Its 40 baseline Unicode-trivia failures and 114 exact
invalid-output differences remain visible, so full correctness is not claimed.

## Generic Unicode scalar intervals

The PEG compiler now lowers `utf8-range LOW HIGH` into byte rules, excluding
overlong, surrogate and out-of-range encodings. Unicode trivia in import
contexts uses these declarative intervals. The operator is language-independent:
24 generated intervals and 12,043 raw byte inputs match the platform strict
UTF-8 decoder in both output modes (289,032 comparisons per mode). Four
ASan unit tests also cover changed Greek/emoji ranges, byte spans, backtracking
and resource failures.

This supplies a reusable basis for raw identifier recognition. It does not yet
replace the legacy identifier scanner, escaped-identifier validation or token
extent logic. The 40 baseline Unicode-trivia acceptance failures remain open.

## Raw Unicode identifier classes

`raw_identifier_grammar.coil` declares 658 Unicode start ranges and 766
continuation ranges through the generic PEG compiler. A development-only
generator expands the existing pinned Unicode 15.1 compressed data, checks
complete scalar counts and embeds the source hash. Production uses only the
generated Coil declarations; it does not invoke Node or the development script.

The cursor adapter now calls these recognizers for raw non-ASCII start and
continuation characters instead of decoding/classifying them through native
Unicode callbacks. Dedicated reporting preserves fatal depth/bounds errors and
their immutable offsets. Zero-depth AST cursor probes verify both start and
inner continuation positions without an AST arena. An independent compressed
data + strict UTF-8 decoder oracle verifies 9,811 byte inputs / 19,622 class
results and byte spans.

This is character classification, not completed identifier or lexer migration.
The scanning loop, ASCII fast path, escaped identifiers, token extent and
Unicode-trivia behavior remain legacy work. An additional Unicode-identifier
workload measures this migrated path; its result must remain visible alongside
the original workloads. No old lookup fallback is retained for raw characters.

The Unicode data attribution now includes the original unicode-id-start 1.2.0
MIT, Apache-2.0 and Unicode license texts, copied from the locally cached primary
crate. The existing Unicode table header referred to LICENSE-UNICODE before
that file was present in this directory. These files cover the provenance of
the preserved data and its generated interval representation.

The completed raw-class benchmark preserves 212 fixture outputs/diagnostics,
with nine paired samples on each of eleven workloads. Candidate/baseline
throughput ranges from 0.9371× to 1.0393×; the new Unicode-identifier workload
is 0.9635×. Per-workload parity fails. The valid Unicode member-name source
remains a separate mandatory failing correctness gate; both binaries reject it.
These are intermediate migration results, not renewed Oxc performance claims.

A subsequent grammar-only foundation adds `raw-name`, a complete unescaped
IdentifierName prefix composed from ASCII alternatives and the same Unicode
start/continuation intervals. Its 9,503 independently derived comparisons pass
with ASan, including malformed UTF-8, nonzero absolute offsets, bounded slices
and Unicode delimiters. This rule does not yet replace the frontend's identifier
loop or ASCII-only member-name guard, and deliberately does not recognize
escaped spellings. Its source change follows the frozen measured binaries;
the raw-class benchmark must not be attributed to the new whole-name rule.
The test harness runs from the parser-generator package to avoid the root
manifest's unrelated SDL/graphics links; the initial root-level ASan run aborted
inside SDL initialization, before a parser test result.

## Member IdentifierName membership

The member-name ASCII guard has been removed. Its attributed production now
checks the complete captured name span with the generated `name` PEG grammar,
including fixed and braced Unicode escapes. Those escape memberships lower to
ordinary hexadecimal byte rules derived from the pinned intervals. The grammar
uses no native Unicode membership callback. 28,739 standalone name-prefix
comparisons pass with ASan; 19,568 accepted prefixes also pass independent
JavaScript property-name syntax compilation.

AST member-name construction uses its ordinary text decoder, without a lexer
`plain` hint. New external AST cases exposed stale metadata preserving raw
escape spellings; the corrected output matches the external oracle, including
optional members. The retained Unicode member source now parses in both output
backends. These are improvements within an unfinished frontend migration.

Token extent is still the legacy word scanner. Its six-digit limit rejects
valid longer leading-zero braced escapes. The generic attributed compiler now
also provides `require-prefix-end`, returning an absolute recognized prefix
end with committed syntax/resource diagnostics. It is not wired into member
extent yet: the event tape can combine multiple source tokens into one word,
and simply committing a shorter prefix could skip invalid trailing bytes.
Proper lexical boundary migration remains required; no broad-byte grammar or
high-byte exception has been added to hide that dependency.

Large sequence/choice emission now uses logarithmic expression depth while
preserving PEG order and fatal short circuiting. The 4,096-alternative/element
ASan stress build is tracked separately because LLVM MachineSinking has taken
more than twelve minutes. It is not counted as passing before it finishes.

## Generic first-byte exclusion and current Oxc measurements

The member-name implementation initially regressed to 0.7609× Oxc throughput
for JS and 0.3275× for TSX (TS remained 1.3871×). The complete raw measurements
and a runtime profile remain in the `member-name-final-*` artifacts. The profile
showed substantial time in generated identifier continuation recognition.

The generic compiler now excludes an overlapping choice when its proven
first-byte set cannot match, provided failure precedes all rule/resource effects.
The byte set is canonicalized to intervals. Bare references stay conservative;
escape calls are explicitly fenced by grammar lookahead. There is no native
identifier fast-path fallback or JavaScript-specific test in this optimization.

The optimized partial frontend measures 1.3359× Oxc for JS, 1.3997× for TS and
1.0285× for TSX, with nine alternating paired samples on the original workloads.
See `target/generic-parser-migration/first-byte-vs-oxc.json` and the matching
`first-byte-build-proof.json`. 72 generic tests, 91 frontend tests, 112 external
AST comparisons and 212 baseline AST/diagnostic comparisons pass. Current
ASan/differential coverage and inherited-check lineage are recorded explicitly
in `first-byte-validation.json`. The eight invalid HIR progress differences
remain visible. Complete generic frontend migration, historical performance
parity and the 50% target are not achieved.
