// Development-only comparison with the archived pre-migration frontend.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';
import { resolve, join } from 'node:path';

const [beforeArg, afterArg] = process.argv.slice(2);
assert.ok(beforeArg && afterArg, 'usage: frontend-lexical-differential.mjs BASELINE_CHECK CANDIDATE_CHECK');
const before = resolve(beforeArg), after = resolve(afterArg);
const numbers = new Set([
  '0', '1', '10', '123456789012345', '1234567890123456', '123456789012345678901234567890',
  '00', '0123', '09', '0n', '00n', '123n', '1_234n', '0_1', '00_1', '0.1_2',
  '.25', '1.', '1.e2', '1e+2', '1e-2', '1e1_2', '1e+', '1__2', '1_', '1._2',
  '0xff', '0XAf_Ffn', '0b1010_0101n', '0o7_7', '0x', '0b2', '0x1_n', '1.5n',
  '1foo', '1é', '1\\u0061', '1$', '0x1nfoo', '0.n', '1e+_2',
]);
let seed = 0x1eafcafe;
const random = n => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed % n; };
for (let i = 0; i < 100; i++) {
  const integer = String(random(1_000_000));
  const text = `${integer}${['', 'n', '.25', 'e+12', '_123', '.2e-3'][random(6)]}`;
  numbers.add(text);
  const at = random(text.length + 1);
  numbers.add(text.slice(0, at) + ['_', 'n', 'e', '.', 'x'][random(5)] + text.slice(at));
}
const strings = new Set(['""', "''", '"plain"', "'a\\\'b'", '"a\\\"b"', '"\\n"', '"\\u0061"', '"\\u{1f600}"', '"\\x41"',
  '"\\uD800"', '"\\u0000"', '"\\uZZZZ"', '"\\u{110000}"', '"unterminated', "'escaped\\'", '"line\ninside"', '"café 😄"']);
for (let i = 0; i < 70; i++) {
  const value = Array.from({ length: random(15) }, () => ['a', ' ', '"', "'", '\\', '\n', '\t', 'é'][random(8)]).join('');
  strings.add(JSON.stringify(value));
}
mkdirSync('target', { recursive: true });
const directory = mkdtempSync(resolve('target/frontend-lexical-'));
const file = join(directory, 'fixture.ts');
function check(exe) {
  try { return { status: 0, text: execFileSync(exe, [file, '--json'], { encoding: 'utf8', timeout: 10_000, maxBuffer: 1024 * 1024 }) }; }
  catch (error) { if (error.status !== 1) throw error; return { status: 1, text: String(error.stdout) }; }
}
let count = 0;
for (const literal of [...numbers, ...strings]) {
  writeFileSync(file, `const value = ${literal};\n`);
  const expected = check(before);
  assert.deepEqual(check(after), expected, `literal behavior differs: ${JSON.stringify(literal)}; source retained at ${file}`);
  count++;
}
// Also exercise the property-name path, independently from value construction.
for (const literal of strings) {
  writeFileSync(file, `const value = { ${literal}: 1 };\n`);
  assert.deepEqual(check(after), check(before), `property behavior differs: ${JSON.stringify(literal)}`);
  count++;
}
for (const literal of ['"plain"', "'a\\b'", '"line&#10;value"', '"line\nbreak"', '"café 😄"', '""', '"unterminated', '"a\\"']) {
  writeFileSync(file, `const value = <Panel text=${literal} />;\n`);
  assert.deepEqual(check(after), check(before), `JSX attribute behavior differs: ${JSON.stringify(literal)}`);
  count++;
}
rmSync(directory, { recursive: true });
console.log(`${count} generated literal/property ASTs and diagnostics identical to the archived frontend`);
