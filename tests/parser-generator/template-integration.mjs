// Independent full-parser acceptance and exact AST checks for template contexts.
// Compile source only; never evaluate the template or its substitutions.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
const [astArg, hirArg, reportArg, oldAst, oldHir] = process.argv.slice(2);
assert.ok(astArg && hirArg && reportArg, 'usage: template-integration.mjs AST HIR REPORT [OLD_AST OLD_HIR]');
const require = createRequire(new URL('../../benchmarks/typescript-ast-oracle/package.json', import.meta.url));
const { parse } = require('@typescript-eslint/typescript-estree');
const referenceVersions = { typescript: require('typescript').version, estree: require('@typescript-eslint/typescript-estree/package.json').version };
assert.deepEqual(referenceVersions, { typescript: '6.0.3', estree: '8.71.2' });
const checkers = { ast: resolve(astArg), hir: resolve(hirArg) };
const baseline = oldAst && oldHir ? { ast: resolve(oldAst), hir: resolve(oldHir) } : {};
const hash = file => createHash('sha256').update(readFileSync(file)).digest('hex');
const tick = String.fromCharCode(96), slash = String.fromCharCode(92), substitution = String.fromCharCode(36, 123);
const cases = [], add = (name, source) => cases.push({ name, source });
// Pinned TypeScript 6.0.3 / TypeScript-ESTree 8.71.2 cooked-value defects.
// Each path and raw spelling is explicit. All other fields remain exact.
// Independently checked with Node's identity tag and a closed escape allowlist:
// target/generic-parser-migration/template-cooked-node-probe.json.
const initPath = ['body', 0, 'declarations', 0, 'init'];
const quasiPath = [...initPath, 'quasi', 'quasis', 0, 'value'];
const referencePins = new Map(Array.from({ length: 9 }, (_, i) =>
 [`escape-true-${49 + i}`, { path: quasiPath, raw: slash + (i + 1) }]));
for (const [name, raw] of [['body-true-530', '8'], ['body-true-531', '01'], ['body-true-533', 'u{}'], ['body-true-535', 'u{110000}']])
 referencePins.set(name, { path: quasiPath, raw: slash + raw });
referencePins.set('tail-invalid-true', { path: [...initPath, 'quasi', 'quasis', 1, 'value'], raw: slash + '8' });
referencePins.set('nested-tagged-invalid-inside-plain', { path: [...initPath, 'expressions', 0, 'quasi', 'quasis', 0, 'value'], raw: slash + '8' });
referencePins.set('nested-tagged-inside-tagged', { path: [...initPath, 'quasi', 'expressions', 0, 'quasi', 'quasis', 0, 'value'], raw: slash + '8' });
const literal = (body, tagged) => (tagged ? 'tag' : '') + tick + body + tick;
for (const tagged of [false, true]) {
 for (let code = 0; code < 128; code++) {
  add(`raw-${tagged}-${code}`, 'const value=' + literal(String.fromCharCode(code), tagged) + ';');
  add(`escape-${tagged}-${code}`, 'const value=' + literal(slash + String.fromCharCode(code), tagged) + ';');
 }
 for (const body of ['', 'π😀', String.fromCodePoint(8232, 8233), slash + '8', slash + '01', slash + 'xZZ', slash + 'u{}', slash + 'u{10ffff}', slash + 'u{110000}', slash + 'uD800', slash + 'u0024{raw}', slash + substitution + 'raw}', slash.repeat(2) + substitution + 'value}', 'a' + substitution + 'value}b' + substitution + 'other}c']) {
  add(`body-${tagged}-${cases.length}`, 'const value=' + literal(body, tagged) + ';');
 }
 add(`tail-invalid-${tagged}`, 'const value=' + literal('a' + substitution + 'value}' + slash + '8', tagged) + ';');
}
add('nested-tagged-invalid-inside-plain', 'const value=' + tick + 'a' + substitution + literal(slash + '8', true) + '}' + tick + ';');
add('nested-plain-invalid-inside-tagged', 'const value=tag' + tick + 'a' + substitution + literal(slash + '8', false) + '}' + tick + ';');
add('nested-tagged-inside-tagged', 'const value=tag' + tick + 'a' + substitution + literal(slash + '8', true) + '}' + tick + ';');
add('tagged-mode-does-not-leak', 'tag' + tick + slash + '8' + tick + '; const value=' + literal(slash + '8', false) + ';');
for (const expression of ['value', ' value ', '({a: 1})', 'value /* } ' + substitution + ' */ ', 'value // }' + String.fromCharCode(10), '/}/.test(value)', 'value / other']) {
 add(`expression-${cases.length}`, 'const result=' + literal('a' + substitution + expression + '}b', false) + ';');
}
add('empty-substitution', 'const value=' + literal(substitution + '}', false) + ';');
add('unclosed-fragment', 'const value=' + tick + 'a' + substitution + 'value}tail');
function normalize(value) {
 if (typeof value === 'bigint' || typeof value === 'number' && !Number.isFinite(value) || value instanceof RegExp) return null;
 if (Array.isArray(value)) return value.map(normalize);
 if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().filter(k => value[k] !== undefined).map(k => [k, normalize(value[k])]));
 return value;
}
const report = { fullMigrationComplete: false, nodeVersion: process.version, referenceVersions, checkerHashes: Object.fromEntries(Object.entries(checkers).map(([k, p]) => [k, hash(p)])), baselineHashes: Object.fromEntries(Object.entries(baseline).map(([k, p]) => [k, hash(p)])), cases: [], differences: [], baselineDifferences: [], exactAstComparisons: 0, referenceRejections: [], referenceDiscrepancies: [] };
const directory = mkdtempSync(join(tmpdir(), 'coil-templates-'));
const run = (binary, file, args = []) => { const r = spawnSync(binary, [file, ...args], { encoding: 'utf8', timeout: 15000, maxBuffer: 16 * 1024 * 1024 }); assert.ifError(r.error); assert.equal(r.signal, null); assert.ok(r.status === 0 || r.status === 1); return { status: r.status, stdout: r.stdout, stderr: r.stderr }; };
try {
 for (const { name, source } of cases) {
  let expected = true;
  try { new Function('"use strict";\n' + source); } catch (error) { assert.ok(error instanceof SyntaxError); expected = false; }
  const file = join(directory, 'source.js'); writeFileSync(file, source);
  const entry = { name, source, nodeAccepts: expected, outputs: {}, baseline: {} };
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
   catch (error) { report.referenceRejections.push({ name, message: error.message }); }
   if (reference) {
    const output = run(checkers.ast, file, ['--json']); assert.equal(output.status, 0);
    const actual = normalize(JSON.parse(output.stdout));
    const pin = referencePins.get(name);
    if (pin) {
     const at = tree => pin.path.reduce((value, key) => value[key], tree);
     const a = at(actual), r = at(reference);
     assert.equal(a.raw, pin.raw); assert.equal(r.raw, pin.raw);
     assert.equal(a.cooked, null); assert.equal(r.cooked, pin.raw);
     r.cooked = null;
     report.referenceDiscrepancies.push({ name, ...pin, referenceCooked: pin.raw, nodeCooked: 'undefined', estreeCooked: null });
    }
    if (!isDeepStrictEqual(actual, reference)) report.differences.push({ name, backend: 'exact-ast', actual, expected: reference });
    report.exactAstComparisons++;
   }
  }
  report.cases.push(entry);
 }
 writeFileSync(reportArg, JSON.stringify(report, null, 2) + '\n');
 assert.equal(report.differences.length, 0, JSON.stringify(report.differences));
 console.log(`${report.cases.length} independent template acceptance probes agree for AST/HIR; ${report.exactAstComparisons} exact AST comparisons; ${report.referenceRejections.length} reference rejections; ${report.baselineDifferences.length} baseline acceptance discrepancies`);
} finally { rmSync(directory, { recursive: true, force: true }); }
