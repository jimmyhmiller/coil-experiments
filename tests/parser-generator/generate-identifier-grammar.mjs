// Repository-development generator. Production recognition is emitted by the
// Coil PEG compiler from the generated declarative scalar intervals.
import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolve } from 'node:path';
import { createHash } from 'node:crypto';
import {parse, replacements} from './coil-source.mjs';
const base = new URL('../../src/experiments/react-hir-frontend/', import.meta.url);
const source = readFileSync(new URL('unicode_identifier_reference.coil', base), 'utf8');
function table(name, size) {
  const text = source.slice(source.indexOf(`(defn ${name} `));
  const match = text.match(/\(array u8 (\d+)\) \[([\s\S]*?)\]/);
  assert.ok(match, `missing ${name}`);
  const values = match[2].trim().split(/\s+/).map(Number);
  assert.equal(Number(match[1]), size ?? values.length);
  assert.equal(values.length, Number(match[1]));
  assert.ok(values.every(x => Number.isInteger(x) && x >= 0 && x <= 255));
  return values;
}
const start = table('unicode-trie-start', 402), continuation = table('unicode-trie-continue', 1793), leaf = table('unicode-leaf');
function member(trie, point) {
  const index = Math.floor(point / 512);
  if (index >= trie.length) return false;
  const offset = trie[index] * 32 + Math.floor(point / 8) % 64;
  assert.ok(offset < leaf.length);
  return ((leaf[offset] >>> (point % 8)) & 1) !== 0;
}
function intervals(trie, joins) {
  const result = []; let begin = -1, count = 0;
  for (let point = 128; point <= 1114112; point++) {
    const matched = point < 1114112 && (member(trie, point) || (joins && (point === 8204 || point === 8205)));
    if (matched) {
      assert.ok(point < 55296 || point > 57343, 'identifier data must exclude surrogates');
      count++; if (begin < 0) begin = point;
    } else if (begin >= 0) { result.push([begin, point - 1]); begin = -1; }
  }
  return { result, count };
}
const starts = intervals(start, false), continues = intervals(continuation, true);
assert.equal(starts.count, 136915); assert.equal(continues.count, 140043);
const hash = createHash('sha256').update(source).digest('hex');
const emit = (name, ranges) => `(define-recognizer ${name} root\n  [(root (choice\n${ranges.map(([a, b]) => `    (utf8-range ${a} ${b})`).join('\n')}))])\n`;
// Lower numeric intervals to ordinary hexadecimal character PEGs. This runs
// only while developing/regenerating the data declaration, never in a parser.
function hexDigit(low, high) {
  const parts = [];
  if (low <= 9) parts.push(`(range ${48 + low} ${48 + Math.min(9, high)})`);
  if (high >= 10) {
    parts.push(`(range ${65 + Math.max(10, low) - 10} ${65 + high - 10})`);
    parts.push(`(range ${97 + Math.max(10, low) - 10} ${97 + high - 10})`);
  }
  return parts.length === 1 ? parts[0] : `(choice ${parts.join(' ')})`;
}
function hexPatterns(low, high, width) {
  if (width === 0) return [[]];
  const scale = 16 ** (width - 1), first = Math.floor(low / scale), last = Math.floor(high / scale);
  if (first === last) return hexPatterns(low % scale, high % scale, width - 1).map(tail => [[first, first], ...tail]);
  const result = hexPatterns(low % scale, scale - 1, width - 1).map(tail => [[first, first], ...tail]);
  if (first + 1 <= last - 1) result.push([[first + 1, last - 1], ...Array(width - 1).fill([0, 15])]);
  result.push(...hexPatterns(0, high % scale, width - 1).map(tail => [[last, last], ...tail]));
  return result;
}
function hexUnion(rows) {
  if (rows[0].length === 0) return '(seq)';
  const groups = [];
  for (let digit = 0; digit < 16; digit++) {
    const tails = rows.filter(row => row[0][0] <= digit && row[0][1] >= digit).map(row => row.slice(1));
    if (tails.length === 0) continue;
    const unique = [...new Map(tails.map(tail => [JSON.stringify(tail), tail])).entries()].sort(([a], [b]) => a.localeCompare(b));
    const key = unique.map(([key]) => key).join(';'), previous = groups.at(-1);
    if (previous && previous.high + 1 === digit && previous.key === key) previous.high = digit;
    else groups.push({ low: digit, high: digit, key, tails: unique.map(([,tail])=>tail) });
  }
  const parts = groups.map(group => `(seq ${hexDigit(group.low, group.high)} ${hexUnion(group.tails)})`);
  return parts.length === 1 ? parts[0] : `(choice ${parts.join('\n     ')})`;
}
function escapedPatterns(ranges, fixed) {
  const result = [];
  for (let width = fixed ? 4 : 1; width <= (fixed ? 4 : 6); width++) {
    const rows = [];
    for (const [low, high] of ranges) {
      const lower = Math.max(low, fixed || width === 1 ? 0 : 16 ** (width - 1));
      const upper = Math.min(high, 16 ** width - 1);
      if (lower <= upper) rows.push(...hexPatterns(lower, upper, width));
    }
    if (rows.length) result.push(`(seq ${hexUnion(rows)}${fixed ? '' : ' (ahead (lit "}"))'})`);
  }
  return `(choice\n${result.map(pattern => `     ${pattern}`).join('\n')})`;
}
const asciiStarts = [[36, 36], [65, 90], [95, 95], [97, 122]];
const allStarts = [...asciiStarts, ...starts.result];
const allContinues = [...asciiStarts, [48, 57], ...continues.result];
function nameRules(escapes, bounded = false, plain = false) {
  return `[(root (seq (ref start) (many (ref continuation))${bounded ? ' (not (choice (lit "\\\\") (range 128 255)))' : ''}))
   (start (choice ${escapes ? '(seq (ahead (lit "\\\\")) (ref escaped-start))' : ''} (range 65 90) (range 97 122) (lit "_") (lit "$")
${starts.result.map(([a, b]) => `     (utf8-range ${a} ${b})`).join('\n')}))
   (continuation (choice ${escapes ? '(seq (ahead (lit "\\\\")) (ref escaped-continuation))' : ''} (range 65 90) (range 97 122) (range 48 57) (lit "_") (lit "$")
${continues.result.map(([a, b]) => `     (utf8-range ${a} ${b})`).join('\n')}))${escapes ? `
   (escaped-start (seq (lit "\\\\u") (choice
     (seq (lit "{") (many (lit "0")) ${escapedPatterns(allStarts, false)} (lit "}"))
     ${escapedPatterns(allStarts, true)})))
   (escaped-continuation (seq (lit "\\\\u") (choice
     (seq (lit "{") (many (lit "0")) ${escapedPatterns(allContinues, false)} (lit "}"))
     ${escapedPatterns(allContinues, true)})))` : ''}${plain ? `
   (plain (seq (choice (range 65 90) (range 97 122) (lit "_") (lit "$"))
               (many (choice (range 65 90) (range 97 122) (range 48 57) (lit "_") (lit "$")))
               (not (choice (lit "\\\\") (range 128 255)))))` : ''}]`;
}
const target = new URL('tsx_grammar.coil', base);
const ruleVector = nameRules(true, true, true);
const definition = '(defn identifier-rules--rules [] (-> Code)\n  `'+ruleVector+')';
const shape = node => [node.kind, node.text, ...(node.children||[]).map(shape)];
export const identifierData = { starts: starts.result, continues: continues.result, sourceHash: hash };
export const referenceMember = (point, continuing) => point >= 128 && point <= 1114111 && (member(continuing ? continuation : start, point) || (continuing && (point === 8204 || point === 8205)));

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  let grammar = readFileSync(target, 'utf8');
  const current = parse(grammar).find(node=>node.children?.[1]?.text==='identifier-rules--rules');
  assert.ok(current, 'authoritative identifier rule factory missing');
  if (process.argv.includes('--check')) {
    assert.deepEqual(shape(current), shape(parse(definition)[0]), 'authoritative identifier grammar is stale');
    assert.ok(grammar.includes(hash), 'identifier source provenance is stale');
  } else {
    grammar = replacements(grammar, [{...current,text:definition}]);
    grammar = grammar.replace(/(Unicode identifier grammar uses pinned Unicode 15\.1 data, source SHA-256:\n;;; )[a-f0-9]{64}/, '$1'+hash);
    writeFileSync(target, grammar);
  }
  console.log(starts.result.length+' start intervals, '+continues.result.length+' continue intervals; '+fileURLToPath(target));
}
