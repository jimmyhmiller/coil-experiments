// Independent full-parser acceptance and complete AST checks for postfix rules.
// Node compiles/checks source only; no fixture is executed.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
const [astArg, hirArg, reportArg, oldAst, oldHir] = process.argv.slice(2);
assert.ok(astArg && hirArg && reportArg, 'usage: member-integration.mjs AST HIR REPORT [OLD_AST OLD_HIR]');
const require = createRequire(new URL('../../benchmarks/typescript-ast-oracle/package.json', import.meta.url));
const { parse } = require('@typescript-eslint/typescript-estree');
assert.equal(require('typescript').version, '6.0.3');
assert.equal(require('@typescript-eslint/typescript-estree/package.json').version, '8.71.2');
const checkers = { ast: resolve(astArg), hir: resolve(hirArg) };
const baseline = oldAst && oldHir ? { ast: resolve(oldAst), hir: resolve(oldHir) } : {};
const hash = file => createHash('sha256').update(readFileSync(file)).digest('hex');
const slash = String.fromCharCode(92), tick = String.fromCharCode(96);
const cases = [], add = (name, source, module = false) => cases.push({ name, source, module });
const referenceRejects = new Map([0, 1, 2].map(i => ['private-optional-' + i, 'An optional chain cannot contain private identifiers.']));
// Existing pinned cooked-value defect, independently verified by Node identity
// tags in template-cooked-node-probe.json. Only these exact paths/spellings vary.
const referencePins = new Map([
 ['context-16', { path: ['body', 0, 'declarations', 0, 'init', 'quasi', 'quasis', 0, 'value'], raw: slash + '8' }],
 ['context-17', { path: ['body', 0, 'declarations', 0, 'init', 'quasi', 'quasis', 1, 'value'], raw: slash + 'u{}' }],
]);
const names = ['x', '$', '_', 'default', 'true', 'null', 'import', 'await', 'π', 'café', '𐐀', 'a' + String.fromCodePoint(0x200c), slash + 'u0078', 'm' + slash + 'u{65}ta'];
const gaps = ['', ' ', '\n', '/*c*/', '//c\n', String.fromCodePoint(0x2028), String.fromCodePoint(0xa0)];
for (const [n, name] of names.entries()) for (const [g, gap] of gaps.entries()) for (const optional of [false, true])
 add(`name-${n}-${g}-${optional}`, 'const result=input' + (optional ? '?.' : '.') + gap + name + ';');
for (const [g, gap] of gaps.entries()) for (const tail of ['[key]', '(value)', '(value, other)', '(...values)', '[key].child', '(value)?.child'])
 add(`optional-${g}-${cases.length}`, 'const result=input?.' + gap + tail + ';');
for (const [i, name] of ['x', 'π', slash + 'u0078'].entries()) {
 add('private-' + i, 'class Box { #' + name + '=1; read(other){return other.#' + name + ';} }');
 add('private-optional-' + i, 'class Box { #' + name + '=1; read(other){return other?.#' + name + ';} }');
 for (const [j, gap] of [' ', '\n', '/*c*/'].entries())
  add(`private-gap-${i}-${j}`, 'class Box { #' + name + '=1; read(other){return other.#' + gap + name + ';} }');
}
for (const [i, source] of [
 'const result=input.#missing;', 'const result=input?.#missing;',
 'const result=input[ ];', 'const result=input?.[ ];', 'const result=input[value + ];',
 'const result=input?.(,);', 'const result=call(...);', 'const result=[...];',
 'const result=[...values, other];', 'const result=call(...values, other);',
 'const result={...value, key: other};', 'const result=input?. /*c*/ (value);',
 'const result=input? .name;', 'const result=input.123;', 'const result=input.#;',
 'const result=input.' + slash + 'u{};',
 'const result=input.tag' + tick + slash + '8' + tick + ';',
 'const result=input.tag' + tick + 'x${value}' + slash + 'u{}' + tick + ';',
 'const result=input.tag' + tick + '${' + tick + slash + '8' + tick + '}' + tick + ';',
].entries()) add('context-' + i, source);
add('trailing-unicode-line', 'const result=input.x' + String.fromCodePoint(0x2028) + ';');
add('trailing-unicode-space', 'const result=input.x' + String.fromCodePoint(0xa0) + ';');
add('invalid-unicode-suffix', 'const result=input.x😀;');
for (const [i, expression] of [
 '(input).name', '((input)).name', '(input)?.name', '(input)[key]',
 '(input).tag' + tick + 'text' + tick, '(input).name.other', '(input).#missing',
].entries()) add('grouped-' + i, 'const result=' + expression + ';');
for (const [i, suffix] of ['meta', '#meta', 'm' + slash + 'u0065ta', 'other', 'meta.name', 'meta?.name', 'meta["url"]'].entries())
 add('import-meta-' + i, 'const result=import.' + suffix + ';', true);
function normalize(value) {
 if (typeof value === 'bigint' || typeof value === 'number' && !Number.isFinite(value) || value instanceof RegExp) return null;
 if (Array.isArray(value)) return value.map(normalize);
 if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().filter(k => value[k] !== undefined).map(k => [k, normalize(value[k])]));
 return value;
}
const report = { fullMigrationComplete: false, nodeVersion: process.version, checkerHashes: Object.fromEntries(Object.entries(checkers).map(([k, p]) => [k, hash(p)])), baselineHashes: Object.fromEntries(Object.entries(baseline).map(([k, p]) => [k, hash(p)])), cases: [], differences: [], baselineDifferences: [], exactAstComparisons: 0, referenceRejections: [], referenceDiscrepancies: [] };
const directory = mkdtempSync(join(tmpdir(), 'coil-members-'));
const run = (binary, file, args = []) => { const r = spawnSync(binary, [file, ...args], { encoding: 'utf8', timeout: 15000, maxBuffer: 16 * 1024 * 1024 }); assert.ifError(r.error); assert.equal(r.signal, null); assert.ok(r.status === 0 || r.status === 1); return { status: r.status, stdout: r.stdout, stderr: r.stderr }; };
try {
 for (const { name, source, module } of cases) {
  let expected = true;
  if (module) {
   const r = spawnSync(process.execPath, ['--check', '--input-type=module'], { input: source, encoding: 'utf8', timeout: 15000 });
   assert.ifError(r.error); assert.equal(r.signal, null); assert.ok(r.status === 0 || r.status === 1); expected = r.status === 0;
  } else try { new Function('"use strict";\n' + source); } catch (error) { assert.ok(error instanceof SyntaxError); expected = false; }
  const file = join(directory, 'source.js'); writeFileSync(file, source);
  const entry = { name, source, module, nodeAccepts: expected, outputs: {}, baseline: {} };
  for (const [backend, binary] of Object.entries(checkers)) {
   const output = run(binary, file); entry.outputs[backend] = output;
   if ((output.status === 0) !== expected) report.differences.push({ name, backend, expected, actual: output.status === 0 });
  }
  for (const [backend, binary] of Object.entries(baseline)) {
   const output = run(binary, file); entry.baseline[backend] = output;
   if ((output.status === 0) !== expected) report.baselineDifferences.push({ name, backend, expected, actual: output.status === 0 });
  }
  if (expected && entry.outputs.ast.status === 0) {
   let reference;
   try { reference = normalize(parse(source, { sourceType: 'module', range: false })); }
   catch (error) {
    const pinned = referenceRejects.get(name) === error.message;
    report.referenceRejections.push({ name, message: error.message, pinned });
    if (!pinned) report.differences.push({ name, backend: 'reference-rejection', message: error.message });
   }
   if (reference) {
    const output = run(checkers.ast, file, ['--json']); assert.equal(output.status, 0);
    const actual = normalize(JSON.parse(output.stdout)); report.exactAstComparisons++;
    const pin = referencePins.get(name);
    if (pin) {
     const at = tree => pin.path.reduce((value, key) => value[key], tree);
     const a = at(actual), r = at(reference);
     assert.equal(a.raw, pin.raw); assert.equal(r.raw, pin.raw);
     assert.equal(a.cooked, null); assert.equal(r.cooked, pin.raw);
     r.cooked = null; report.referenceDiscrepancies.push({ name, ...pin });
    }
    if (!isDeepStrictEqual(actual, reference)) report.differences.push({ name, backend: 'exact-ast', actual, expected: reference });
   }
  }
  report.cases.push(entry);
 }
 writeFileSync(reportArg, JSON.stringify(report, null, 2) + '\n');
 assert.equal(report.differences.length, 0, JSON.stringify(report.differences));
 console.log(`${cases.length} independent postfix acceptance probes agree for AST/HIR; ${report.exactAstComparisons} exact AST comparisons; ${report.referenceRejections.length} reference rejections; ${report.baselineDifferences.length} baseline acceptance discrepancies`);
} finally { rmSync(directory, { recursive: true, force: true }); }
