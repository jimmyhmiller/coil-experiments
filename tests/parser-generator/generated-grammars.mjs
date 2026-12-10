import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

// Test-only independent interpreter. Positions are values, so backtracking
// cannot share the compiled runtime's mutable-state/rollback implementation.
function recognize(expression, source, position, rules) {
  const [op, ...args] = expression;
  switch (op) {
    case 'lit': return source.startsWith(args[0], position) ? position + args[0].length : -1;
    case 'range': return position < source.length && args[0] <= source.charCodeAt(position) && source.charCodeAt(position) <= args[1] ? position + 1 : -1;
    case 'any': return position < source.length ? position + 1 : -1;
    case 'end': return position === source.length ? position : -1;
    case 'ref': return recognize(rules[args[0]], source, position, rules);
    case 'seq': {
      let cursor = position;
      for (const child of args) { cursor = recognize(child, source, cursor, rules); if (cursor < 0) return -1; }
      return cursor;
    }
    case 'choice': {
      for (const child of args) { const result = recognize(child, source, position, rules); if (result >= 0) return result; }
      return -1;
    }
    case 'opt': { const result = recognize(args[0], source, position, rules); return result < 0 ? position : result; }
    case 'ahead': return recognize(args[0], source, position, rules) >= 0 ? position : -1;
    case 'not': return recognize(args[0], source, position, rules) < 0 ? position : -1;
    case 'many': case 'some': {
      let cursor = position, count = 0;
      while (true) {
        const next = recognize(args[0], source, cursor, rules);
        if (next < 0) break;
        assert.ok(next > cursor, 'test generator produced nullable repetition');
        cursor = next; count++;
      }
      return op === 'some' && count === 0 ? -1 : cursor;
    }
    default: throw Error(op);
  }
}
function emit(expression) {
  return `(${expression.map((part, i) => Array.isArray(part) ? emit(part) : typeof part === 'number' ? part : i === 0 || expression[0] === 'ref' ? part : JSON.stringify(part)).join(' ')})`;
}
let seed = 0xc01dfeed;
function random(n) { seed = (Math.imul(seed, 1103515245) + 12345) >>> 0; return seed % n; }
function consuming() { return [['lit', 'a'], ['lit', 'b'], ['lit', 'ab'], ['range', 97, 98], ['ref', 'letter']][random(5)]; }
function expression(depth = 0) {
  if (depth >= 3) return [consuming(), ['end'], ['lit', ''], ['any']][random(4)];
  switch (random(9)) {
    case 0: return ['seq', expression(depth + 1), expression(depth + 1)];
    case 1: return ['choice', expression(depth + 1), expression(depth + 1)];
    case 2: return ['opt', expression(depth + 1)];
    case 3: return ['ahead', expression(depth + 1)];
    case 4: return ['not', expression(depth + 1)];
    case 5: return ['many', consuming()];
    case 6: return ['some', consuming()];
    default: return consuming();
  }
}
const grammars = [
  ['seq', ['many', ['ref', 'letter']], ['end']],
  ['choice', ['seq', ['lit', 'a'], ['lit', '!']], ['seq', ['lit', 'a'], ['lit', 'b']]],
  ['seq', ['opt', ['seq', ['lit', 'a'], ['lit', '!']]], ['some', ['ref', 'letter']]],
  ['seq', ['ahead', ['lit', 'ab']], ['not', ['lit', 'aa']], ['any'], ['any']],
  ['choice', ['seq', ['lit', '('], ['ref', 'root'], ['lit', ')']], ['lit', 'x']],
];
while (grammars.length < 40) grammars.push(expression());
grammars.push(
  ['choice', ['seq', ['lit', 'a'], ['lit', 'b']], ['seq', ['lit', 'b'], ['lit', 'a']]],
  ['seq', ['many', ['choice', ['seq', ['lit', 'a'], ['lit', '!']], ['seq', ['lit', 'b'], ['lit', '!']]]], ['end']],
  ['choice', ['seq', ['some', ['range', 48, 57]], ['lit', '!']], ['seq', ['lit', '\\'], ['any']]],
  ['choice', ['seq', ['lit', 'ab'], ['not', ['lit', '!']]], ['seq', ['lit', 'b'], ['ahead', ['end']]]],
);
const inputs = new Set(['', 'a', 'b', 'ab', 'aa', 'ba', 'a!', 'ab!', 'x', '(x)', '((x))', '(x', 'aabbb']);
for (let i = 0; i < 80; i++) inputs.add(Array.from({ length: random(7) }, () => 'ab!'[random(3)]).join(''));
for (const input of ['123!', '12?', '\\a', '\\', 'b!a!', 'b!', 'ac']) inputs.add(input);
const forms = [
  '(module generated-grammar-differential)',
  '(import "coil.primitive" :as p)',
  '(import "experiments.parser-generator.runtime" :as runtime)',
  '(import "experiments.parser-generator.generator" :use [define-parser define-recognizer])',
];
let accepted = 0, rejected = 0;
for (let i = 0; i < grammars.length; i++) {
  const root = grammars[i];
  forms.push(`(define-parser parse-${i} root [(root ${emit(root)}) (letter (range 97 98))])`);
  forms.push(`(define-recognizer recognize-${i} root [(root ${emit(root)}) (letter (range 97 98))])`);
  forms.push(`(deftest generated-grammar-${i}\n(let [nodes (p/cast (ptr runtime/Node) (p/alloc-stack (array runtime/Node 1024)))]`);
  for (const input of inputs) {
    const expected = recognize(root, input, 0, { root, letter: ['range', 97, 98] }) === input.length;
    if (expected) accepted++; else rejected++;
    forms.push(`(let [result (parse-${i} ${JSON.stringify(input)} nodes 1024 128)] (assert (= (.ok result) ${expected})) (assert (= (.error result) ${expected ? 'runtime/OK' : 'runtime/SYNTAX'})))`);
    forms.push(`(let [result (recognize-${i} ${JSON.stringify(input)} 0 128)] (assert (= (and (.ok result) (= (.consumed result) ${input.length})) ${expected})) (assert (= (.count result) 0)))`);
  }
  forms.push('))');
}
const project = fileURLToPath(new URL('../../', import.meta.url));
mkdirSync(join(project, 'target'), { recursive: true });
const directory = mkdtempSync(join(project, 'target/generated-grammars-'));
const file = join(directory, 'differential.coil');
writeFileSync(file, forms.join('\n') + '\n');
const result = spawnSync(process.env.COIL_COMPILER || 'coil', ['test', file, '--jobs', '1', '--meta-opt=0', '-O0'], { encoding: 'utf8', cwd: project, timeout: 120_000, maxBuffer: 4 * 1024 * 1024 });
assert.ifError(result.error);
assert.equal(result.status, 0, `generated grammars failed; source retained at ${file}\n${result.stdout}\n${result.stderr}`);
rmSync(directory, { recursive: true });
console.log(`${grammars.length} grammars, ${grammars.length * inputs.size} independent PEG comparisons in both CST and recognizer modes (${accepted} accepts, ${rejected} rejects)`);
