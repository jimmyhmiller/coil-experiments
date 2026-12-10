import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve, join } from 'node:path';

const header = `(module value-sequence-negative)
(import "experiments.parser-generator.value-sequence" :as sequence)
(import "experiments.parser-generator.byte-cursor" :as cursor)
(defn invalid [(steps Code) (inputs Code) (references Code)] (-> Code)
  (let [parser (p/fresh-identifier "parser")]
    \`(defn rejected [(~parser (ptr cursor/Cursor))] (-> u64)
       ~(sequence/compile-with-lookahead steps inputs references parser
          (sequence/CursorOperations :position \`cursor/position :expect \`cursor/expect! :peek \`cursor/at? :source \`cursor/source :report \`cursor/report! :eof \`cursor/eof? :commit \`cursor/commit-span!)
          \`(= (.error ~parser) 0) \`(cast u64 0)))))
`;
// The primitive alias is needed by the test wrapper, not supplied to grammar.
const sourceHeader = header.replace('(import "experiments.parser-generator.value-sequence"', '(import "coil.primitive" :as p)\n(import "experiments.parser-generator.value-sequence"');
const cases = [
  ["fold-while-arity","[(fold-while a 0 []) (finish a)] [] []","fold-while expects capture, initial value, observation sequence and body"],
  ["fold-while-no-finish","[(fold-while a 0 [(bind p (capture true))] [(finish a)]) (finish a)] [] []","fold-while observation must finish with a predicate"],
  ["fold-while-consuming-observation","[(fold-while a 0 [(expect 97) (finish true)] [(finish a)]) (finish a)] [] []","fold-while observation must bind nonconsuming values or finish"],
  ["fold-while-constructor-observation","[(fold-while a 0 [(bind p (construct scanner)) (finish true)] [(finish a)]) (finish a)] [] []","repetition stop must be nonconsuming lookahead or a scalar capture"],
  ["fold-while-parser-observation","[(fold-while a 0 [(bind p (call f)) (finish true)] [(finish a)]) (finish a)] [] [(f cursor/position 0)]","repetition stop must be nonconsuming lookahead or a scalar capture"],
  ["fold-while-hidden-call","[(fold-while a 0 [(bind p (choose-if true (capture true) (call f))) (finish p)] [(finish a)]) (finish a)] [] [(f cursor/position 0)]","repetition stop must be nonconsuming lookahead or a scalar capture"],
  ["fold-while-shadow-accumulator","[(fold-while a 0 [(bind a (capture true)) (finish a)] [(finish a)]) (finish a)] [] []","duplicate production capture"],
  ["fold-while-shadow-outer","[(fold-while a 0 [(bind x (capture true)) (finish x)] [(finish a)]) (finish a)] [(x 0)] []","duplicate production capture"],
  ["fold-while-capture-leak","[(fold-while a 0 [(bind p (capture false)) (finish p)] [(finish a)]) (finish p)] [] []","unknown production capture"],
  ["fold-while-native-predicate","[(fold-while a 0 [(finish (native scan))] [(finish a)]) (finish a)] [] []","production arguments must be captures"],
  ["fold-while-early-finish","[(fold-while a 0 [(finish false) (bind p (capture true))] [(finish a)]) (finish a)] [] []","fold-while observation must end with one predicate"],
  ["probe-lexeme-arity", "[(bind t (probe-lexeme f 0)) (finish 0)] [] [(f cursor/position 3)]", "probe-lexeme expects rule, start and depth limit"],
  ["probe-lexeme-native", "[(bind t (probe-lexeme f (native scan) 16)) (finish 0)] [] [(f cursor/position 3)]", "production arguments must be captures"],
  ["probe-lexeme-missing-rule", "[(bind t (probe-lexeme f 0 16)) (finish 0)] [] []", "undefined production reference"],
  ["probe-lexeme-rule-arity", "[(bind t (probe-lexeme f 0 16)) (finish 0)] [] [(f cursor/position 1)]", "span-match reference must declare three arguments"],
  ["probe-lexeme-no-source", "[(bind t (probe-lexeme f 0 16)) (finish 0)] [] [(f cursor/position 3)]", "span-match requires source and error-report cursor operations", "cursor/source"],
  ["sequence-arity","[(bind x (sequence 0)) (finish 0)] [] []","sequence expects a failure value and a step vector"],
  ["sequence-body-kind","[(bind x (sequence 0 (native parse))) (finish 0)] [] []","sequence expects a failure value and a step vector"],
  ["sequence-no-finish","[(bind x (sequence 0 [])) (finish 0)] [] []","production sequence must end with (finish VALUE)"],
  ["sequence-native-body","[(bind x (sequence 0 [(native parse) (finish 0)])) (finish 0)] [] []","unknown production sequence operator"],
  ["sequence-native-fallback","[(bind x (sequence (native parse) [(finish 0)])) (finish 0)] [] []","production arguments must be captures"],
  ["sequence-capture-leak","[(bind x (sequence 0 [(bind local (capture 1)) (finish local)])) (finish local)] [] []","unknown production capture"],
  ["sequence-shadow-capture","[(bind x (capture 1)) (bind y (sequence 0 [(bind x (capture 2)) (finish x)])) (finish y)] [] []","duplicate production capture"],
  ["sequence-consuming-stop","[(each-until-match (sequence false [(expect 97) (finish true)]) [(finish 0)]) (finish 0)] [] []","repetition stop must be nonconsuming lookahead or a scalar capture"],
  ["sequence-dead-native-branch","[(bind x (choose-if true (capture 0) (sequence 0 [(native parse) (finish 0)]))) (finish x)] [] []","unknown production sequence operator"],
  ['record-field-arity', '[(finish (field x))] [(x 0)] []', 'field expects a captured value and a literal field name'],
  ['record-field-dynamic-name', '[(finish (field x (call f)))] [(x 0)] []', 'field expects a captured value and a literal field name'],
  ['record-field-unknown-capture', '[(finish (field unknown kind))] [] []', 'unknown production capture'],
  ['record-field-hidden-native', '[(finish (field (native parse) kind))] [] []', 'production arguments must be captures'],
  ['lexeme-arity', '[(bind t (require-lexeme f 0 128)) (finish 0)] [] [(f cursor/position 3)]', 'require-lexeme expects rule, start, depth limit and syntax error code'],
  ['lexeme-zero-code', '[(bind t (require-lexeme f 0 128 0)) (finish 0)] [] [(f cursor/position 3)]', 'require-lexeme syntax error code must be positive'],
  ['lexeme-negative-code', '[(bind t (require-lexeme f 0 128 -2)) (finish 0)] [] [(f cursor/position 3)]', 'require-lexeme syntax error code must be positive'],
  ['lexeme-no-source', '[(bind t (require-lexeme f 0 128 2)) (finish 0)] [] [(f cursor/position 3)]', 'require-lexeme requires source and error-report cursor operations', 'cursor/source'],
  ['lexeme-ref-arity', '[(bind t (require-lexeme f 0 128 2)) (finish 0)] [] [(f cursor/position 1)]', 'require-lexeme reference must declare three arguments'],
  ['lexeme-native-start', '[(bind t (require-lexeme f (native scan) 128 2)) (finish 0)] [] [(f cursor/position 3)]', 'production arguments must be captures'],
  ['lexeme-unknown-code', '[(bind t (require-lexeme f 0 128 unknown)) (finish 0)] [] [(f cursor/position 3)]', 'unknown production capture'],
  ['token-attribute-arity', '[(finish (token-end x 0))] [(x 0)] []', 'scalar grammar operator argument count mismatch'],
  ['token-unknown-capture', '[(finish (token-kind unknown))] [] []', 'unknown production capture'],
  ['lexeme-stop', '[(each-until-match (require-lexeme f 0 128 2) [(finish 0)]) (finish 0)] [] [(f cursor/position 3)]', 'repetition stop must be nonconsuming lookahead or a scalar capture'],
  ['commit-arity', '[(consume-span) (finish 0)] [] []', 'consume-span expects one absolute source endpoint'],
  ['span-extra', '[(consume-span 1 callback) (finish 0)] [] []', 'consume-span expects one absolute source endpoint'],
  ['span-no-commit', '[(consume-span 1) (finish 0)] [] []', 'consume-span requires a commit cursor operation', 'cursor/commit-span!'],
  ['span-native', '[(consume-span (native skip)) (finish 0)] [] []', 'production arguments must be captures'],
  ['span-unknown', '[(consume-span endpoint) (finish 0)] [] []', 'unknown production capture'],
  ['match-stop-arity', '[(each-until-match (capture true)) (finish 0)] [] []', 'each-until-match expects a nonconsuming predicate and body ending with (finish 0)'],
  ['match-stop-native', '[(each-until-match (native parse) [(finish 0)]) (finish 0)] [] []', 'repetition stop must be nonconsuming lookahead or a scalar capture'],
  ['match-stop-call', '[(each-until-match (call f) [(finish 0)]) (finish 0)] [] [(f cursor/position 0)]', 'repetition stop must be nonconsuming lookahead or a scalar capture'],
  ['match-stop-constructor', '[(each-until-match (construct scanner) [(finish 0)]) (finish 0)] [] []', 'repetition stop must be nonconsuming lookahead or a scalar capture'],
  ['match-stop-hidden-call', '[(each-until-match (choose [93] (capture true) (call f)) [(finish 0)]) (finish 0)] [] [(f cursor/position 0)]', 'repetition stop must be nonconsuming lookahead or a scalar capture'],
  ['match-stop-unreachable-call', '[(each-until-match (choose-if true (capture true) (call f)) [(finish 0)]) (finish 0)] [] [(f cursor/position 0)]', 'repetition stop must be nonconsuming lookahead or a scalar capture'],
  ['match-stop-choice-arity', '[(each-until-match (choose [93]) [(finish 0)]) (finish 0)] [] []', 'stop choice requires a condition and two nonconsuming branches'],
  ['match-stop-required-prefix', '[(each-until-match (require-prefix f 0 128 2) [(finish 0)]) (finish 0)] [] [(f cursor/position 3)]', 'repetition stop must be nonconsuming lookahead or a scalar capture'],
  ['match-stop-no-source', '[(each-until-match (prefix-match f 0 128) [(finish 0)]) (finish 0)] [] [(f cursor/position 3)]', 'span-match requires source and error-report cursor operations', 'cursor/source'],
  ['match-stop-no-eof', '[(each-until-match (capture true) [(finish 0)]) (finish 0)] [] []', 'each-until-match requires an EOF cursor operation', 'cursor/eof?'],
  ['match-stop-body-value', '[(each-until-match (capture true) [(finish 7)]) (finish 0)] [] []', 'each-until-match expects a nonconsuming predicate and body ending with (finish 0)'],
  ['match-stop-capture-leak', '[(each-until-match (capture false) [(bind x (capture 1)) (expect 97) (finish 0)]) (finish x)] [] []', 'unknown production capture'],
  ['until-arity', '[(each-until [93]) (finish 0)] [] []', 'each-until expects a byte prefix and body ending with (finish 0)'],
  ['until-native-stop', '[(each-until (native close) [(finish 0)]) (finish 0)] [] []', 'lookahead requires a nonempty byte vector'],
  ['until-empty-stop', '[(each-until [] [(finish 0)]) (finish 0)] [] []', 'lookahead requires a nonempty byte vector'],
  ['until-byte-range', '[(each-until [256] [(finish 0)]) (finish 0)] [] []', 'lookahead byte must be in [0,255]'],
  ['until-extra-callback', '[(each-until [93] [(finish 0)] callback) (finish 0)] [] []', 'each-until expects a byte prefix and body ending with (finish 0)'],
  ['until-body-value', '[(each-until [93] [(finish 7)]) (finish 0)] [] []', 'each-until expects a byte prefix and body ending with (finish 0)'],
  ['until-no-eof', '[(each-until [93] [(finish 0)]) (finish 0)] [] []', 'each-until requires an EOF cursor operation', 'cursor/eof?'],
  ['until-no-peek', '[(each-until [93] [(finish 0)]) (finish 0)] [] []', 'cursor operations must name functions', 'cursor/at?'],
  ['until-native-body', '[(each-until [93] [(native parse) (finish 0)]) (finish 0)] [] []', 'unknown production sequence operator'],
  ['until-capture-leak', '[(each-until [93] [(bind inner (capture 1)) (expect 97) (finish 0)]) (finish inner)] [] []', 'unknown production capture'],
  ['until-end-arity', '[(each-until-end) (finish 0)] [] []', 'each-until-end expects a body ending with (finish 0)'],
  ['until-end-native', '[(each-until-end (native parse)) (finish 0)] [] []', 'each-until-end expects a body ending with (finish 0)'],
  ['until-end-value', '[(each-until-end [(finish 7)]) (finish 0)] [] []', 'each-until-end expects a body ending with (finish 0)'],
  ['until-end-extra-argument', '[(each-until-end [(finish 0)] callback) (finish 0)] [] []', 'each-until-end expects a body ending with (finish 0)'],
  ['until-end-no-eof', '[(each-until-end [(finish 0)]) (finish 0)] [] []', 'each-until-end requires an EOF cursor operation', 'cursor/eof?'],
  ['until-end-body-native', '[(each-until-end [(native parse) (finish 0)]) (finish 0)] [] []', 'unknown production sequence operator'],
  ['until-end-capture-leak', '[(each-until-end [(bind inner (capture 1)) (expect 97) (finish 0)]) (finish inner)] [] []', 'unknown production capture'],
  ['prefix-end-arity', '[(bind x (require-prefix-end f 0 8)) (finish x)] [] [(f cursor/position 3)]', 'require-prefix expects rule, start, depth limit and syntax error code'],
  ['prefix-end-zero-code', '[(bind x (require-prefix-end f 0 8 0)) (finish x)] [] [(f cursor/position 3)]', 'require-prefix syntax error code must be positive'],
  ['prefix-end-code-escape', '[(bind x (require-prefix-end f 0 8 (native error))) (finish x)] [] [(f cursor/position 3)]', 'production arguments must be captures'],
  ['required-prefix-arity', '[(bind x (require-prefix f 0 8)) (finish x)] [] [(f cursor/position 3)]', 'require-prefix expects rule, start, depth limit and syntax error code'],
  ['required-prefix-zero-code', '[(bind x (require-prefix f 0 8 0)) (finish x)] [] [(f cursor/position 3)]', 'require-prefix syntax error code must be positive'],
  ['required-prefix-negative-code', '[(bind x (require-prefix f 0 8 -1)) (finish x)] [] [(f cursor/position 3)]', 'require-prefix syntax error code must be positive'],
  ['required-prefix-code-escape', '[(bind x (require-prefix f 0 8 (native error))) (finish x)] [] [(f cursor/position 3)]', 'production arguments must be captures'],
  ['prefix-arity', '[(bind x (prefix-match f 0)) (finish x)] [] [(f cursor/position 3)]', 'prefix-match expects rule, start and depth limit'],
  ['prefix-unknown-rule', '[(bind x (prefix-match f 0 8)) (finish x)] [] []', 'undefined production reference'],
  ['prefix-rule-arity', '[(bind x (prefix-match f 0 8)) (finish x)] [] [(f cursor/position 1)]', 'span-match reference must declare three arguments'],
  ['prefix-code-escape', '[(bind x (prefix-match f (native parse) 8)) (finish x)] [] [(f cursor/position 3)]', 'production arguments must be captures'],
  ['prefix-no-source', '[(bind x (prefix-match f 0 8)) (finish x)] [] [(f cursor/position 3)]', 'span-match requires source and error-report cursor operations', 'cursor/source'],
  ['prefix-no-report', '[(bind x (prefix-match f 0 8)) (finish x)] [] [(f cursor/position 3)]', 'span-match requires source and error-report cursor operations', 'cursor/report!'],
  ['span-arity', '[(bind x (span-match f 0 1)) (finish x)] [] [(f cursor/position 3)]', 'span-match expects rule, start, end and depth limit'],
  ['span-unknown-rule', '[(bind x (span-match f 0 1 8)) (finish x)] [] []', 'undefined production reference'],
  ['span-rule-arity', '[(bind x (span-match f 0 1 8)) (finish x)] [] [(f cursor/position 1)]', 'span-match reference must declare three arguments'],
  ['span-code-escape', '[(bind x (span-match f (native parse) 1 8)) (finish x)] [] [(f cursor/position 3)]', 'production arguments must be captures'],
  ['span-no-source', '[(bind x (span-match f 0 1 8)) (finish x)] [] [(f cursor/position 3)]', 'span-match requires source and error-report cursor operations', 'cursor/source'],
  ['span-no-report', '[(bind x (span-match f 0 1 8)) (finish x)] [] [(f cursor/position 3)]', 'span-match requires source and error-report cursor operations', 'cursor/report!'],
  ['require-arity', '[(require true false) (finish 0)] [] []', 'require expects one scalar predicate'],
  ['require-native', '[(require (native parse)) (finish 0)] [] []', 'production arguments must be captures'],
  ['scalar-arity', '[(finish (add 1))] [] []', 'scalar grammar operator argument count mismatch'],
  ['scalar-code-escape', '[(finish (add 1 (parse-source)))] [] []', 'production arguments must be captures'],
  ['scalar-unbound-field-root', '[(finish (= (field state source) 0))] [] []', 'unknown production capture'],
  ['ahead-arity', '[(bind x (ahead [97] [98])) (finish 0)] [] []', 'ahead expects one byte vector'],
  ['ahead-empty', '[(bind x (ahead [])) (finish 0)] [] []', 'lookahead requires a nonempty byte vector'],
  ['choose-if-arity', '[(bind x (choose-if true (capture 1))) (finish x)] [] []', 'choose-if requires condition and two producers'],
  ['choose-if-escape', '[(bind x (choose-if (native parse) (capture 1) (capture 2))) (finish x)] [] []', 'production arguments must be captures'],
  ['fold-short', '[(fold-separated info 0 44 93 true) (finish 0)] [] []', 'fold-separated expects'],
  ['fold-bad-name', '[(fold-separated 0 0 44 93 true [(finish 0)]) (finish 0)] [] []', 'fold-separated expects'],
  ['fold-bad-byte', '[(fold-separated info 0 256 93 true [(finish 0)]) (finish 0)] [] []', 'fold-separated expects'],
  ['fold-bad-initial', '[(fold-separated info (native parse) 44 93 true [(finish info)]) (finish info)] [] []', 'production arguments must be captures'],
  ['fold-duplicate', '[(fold-separated info 0 44 93 true [(finish info)]) (finish info)] [(info 0)] []', 'duplicate production capture'],
  ['fold-body-escape', '[(fold-separated info 0 44 93 true [(bind local (capture 1)) (finish info)]) (finish local)] [] []', 'unknown production capture'],
  ['fold-no-finish', '[(fold-separated info 0 44 93 true [(expect 97)]) (finish info)] [] []', 'production sequence must end with'],
  ['choose-empty', '[(bind x (choose [] (capture 1) (capture 2))) (finish x)] [] []', 'lookahead requires a nonempty byte vector'],
  ['choose-byte-range', '[(bind x (choose [256] (capture 1) (capture 2))) (finish x)] [] []', 'lookahead byte must be in [0,255]'],
  ['choose-arity', '[(bind x (choose [97] (capture 1))) (finish x)] [] []', 'choose requires bytes and two producers'],
  ['choose-code-escape', '[(bind x (choose [97] (native parse) (capture 2))) (finish x)] [] []', 'unknown production value operator'],
  ['capture-arity', '[(bind x (capture 1 2)) (finish x)] [] []', 'capture expects one value'],
  ['separated-short', '[(each-separated 44 93 true) (finish 0)] [] []', 'each-separated expects'],
  ['separated-byte', '[(each-separated -1 93 true [(finish 0)]) (finish 0)] [] []', 'each-separated expects'],
  ['separated-trailing', '[(each-separated 44 93 yes [(finish 0)]) (finish 0)] [] []', 'each-separated expects'],
  ['separated-body', '[(each-separated 44 93 true [(finish 1)]) (finish 0)] [] []', 'separated body must'],
  ['separated-no-finish', '[(each-separated 44 93 true [(expect 97)]) (finish 0)] [] []', 'separated body must'],
  ['separated-no-scope-escape', '[(each-separated 44 93 true [(bind x (capture 1)) (finish 0)]) (finish x)] [] []', 'unknown production capture'],
  ['unknown-step', '[(callback parse)] [] []', 'unknown production sequence operator'],
  ['native-value', '[(bind x (native parse)) (finish x)] [] []', 'unknown production value operator'],
  ['unknown-rule', '[(bind x (call missing)) (finish x)] [] []', 'undefined production reference'],
  ['wrong-arity', '[(bind x (call child)) (finish x)] [] [(child cursor/expect! 1)]', 'production reference argument count mismatch'],
  ['unknown-capture', '[(finish missing)] [] []', 'unknown production capture'],
  ['duplicate-capture', '[(bind x (construct identity 1)) (finish x)] [(x 0)] []', 'duplicate production capture'],
  ['code-escape', '[(bind x (construct identity (peek-source))) (finish x)] [] []', 'production arguments must be captures'],
  ['byte-range', '[(expect 256) (finish 0)] [] []', 'expect requires a literal byte'],
  ['missing-finish', '[(expect 97)] [] []', 'production sequence must end with'],
  ['early-finish', '[(finish 0) (expect 97)] [] []', 'finish requires one value and must be the final step'],
  ['bad-binding', '[(finish 0)] [(name)] []', 'malformed production binding/reference'],
  ['bad-reference', '[(finish 0)] [] [(name function)]', 'malformed production binding/reference'],
  ['negative-arity', '[(finish 0)] [] [(name function -1)]', 'production reference expects function and nonnegative arity'],
  ["fold-until-arity","[(fold-until count 0 false) (finish 0)] [] []","fold-until expects capture, initial value, scalar stop predicate and body"],
  ["fold-until-name","[(fold-until 1 0 false [(finish 0)]) (finish 0)] [] []","fold-until expects capture, initial value, scalar stop predicate and body"],
  ["fold-until-empty-body","[(fold-until count 0 false []) (finish 0)] [] []","fold-until expects capture, initial value, scalar stop predicate and body"],
  ["fold-until-duplicate","[(bind count (capture 1)) (fold-until count 0 false [(finish 0)]) (finish 0)] [] []","duplicate production capture"],
  ["fold-until-self-initial","[(fold-until count count true [(finish 0)]) (finish 0)] [] []","unknown production capture"],
  ["fold-until-native-stop","[(fold-until count 0 (native scanner) [(finish 0)]) (finish 0)] [] []","production arguments must be captures"],
  ["fold-until-call-stop","[(fold-until count 0 (call child) [(finish 0)]) (finish 0)] [] [(child cursor/position 0)]","production arguments must be captures"],
  ["fold-until-constructor-stop","[(fold-until count 0 (construct scanner) [(finish 0)]) (finish 0)] [] []","production arguments must be captures"],
  ["fold-until-hidden-call","[(fold-until count 0 (if true true (call child)) [(finish 0)]) (finish 0)] [] [(child cursor/position 0)]","production arguments must be captures"],
  ["fold-until-local-leak","[(fold-until count 0 true [(bind local (capture 1)) (finish local)]) (finish local)] [] []","unknown production capture"],
  ["fold-until-unchecked-body","[(fold-until count 0 true [(bind x (call missing)) (finish x)]) (finish 0)] [] []","undefined production reference"],
  ["fold-until-no-finish","[(fold-until count 0 true [(expect 97)]) (finish 0)] [] []","production sequence must end with (finish VALUE)"],
  ['duplicate-reference', '[(finish 0)] [] [(name a 0) (name b 0)]', 'duplicate production binding/reference'],
  ['invalid-step', '[[]] [] []', 'production step must be an operator list'],
];
mkdirSync('target', { recursive: true });
const directory = mkdtempSync(resolve('target/value-sequence-negative-'));
for (const [name, declaration, message, unavailable] of cases) {
  const file = join(directory, `${name}.coil`);
  writeFileSync(file, `${unavailable ? sourceHeader.replace(unavailable, "(unavailable)") : sourceHeader}\n(invalid ${declaration})\n`);
  const result = spawnSync(process.env.COIL_COMPILER || 'coil', ['check', file], { encoding: 'utf8', timeout: 60_000 });
  assert.ifError(result.error);
  assert.equal(result.status, 1, `${name}: expected compile rejection\n${result.stdout}\n${result.stderr}`);
  assert.ok(`${result.stdout}\n${result.stderr}`.includes(message), `${name}: missing ${message}; source retained at ${file}\n${result.stderr}`);
  if (name === 'span-arity') {
    writeFileSync(file, `${sourceHeader}\n(invalid ${declaration})\n(defn main [] (-> i64) 0)\n`);
    const executable = join(directory, 'invalid-parser');
    const built = spawnSync(process.env.COIL_COMPILER || 'coil', ['build', file, '--release', '-o', executable], { encoding: 'utf8', timeout: 60_000 });
    assert.ifError(built.error);
    assert.equal(built.status, 1, 'invalid grammar must also fail native build');
    assert.ok((built.stdout + built.stderr).includes(message), 'build must retain grammar diagnostic');
    assert.ok(!existsSync(executable), 'invalid grammar must not emit a runnable parser');
  }
  console.log(`ok ${name}`);
}
rmSync(directory, { recursive: true });
console.log(`${cases.length} invalid attributed sequences rejected with expected diagnostics`);
