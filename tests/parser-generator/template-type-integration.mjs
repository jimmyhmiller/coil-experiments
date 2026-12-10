// Development-only full-tree oracle for template literal types and their nesting.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
const [astArg, hirArg, reportArg] = process.argv.slice(2);
assert.ok(astArg && hirArg && reportArg, 'usage: template-type-integration.mjs AST HIR REPORT');
const require = createRequire(new URL('../../benchmarks/typescript-ast-oracle/package.json', import.meta.url));
const { parse } = require('@typescript-eslint/typescript-estree');
const ts = require('typescript');
assert.equal(ts.version, '6.0.3');
const checkers = { ast: resolve(astArg), hir: resolve(hirArg) };
const hash = file => createHash('sha256').update(readFileSync(file)).digest('hex');
const tick = String.fromCharCode(96), slash = String.fromCharCode(92), substitution = String.fromCharCode(36, 123);
const literal = body => tick + body + tick;
const cases = [], add = (name, type) => cases.push({ name, source: 'type Value<T> = ' + type + ';\n' });
const raw = ['', 'text', 'π😀', '\n\r\n', '/* raw */', slash + 'n', slash + 'u{1f600}', slash + 'uD800', slash + substitution + 'raw}', slash + tick];
for (const [i, body] of raw.entries()) add('plain-' + i, literal(body));
const types = ['string', 'number', 'boolean', 'null', 'undefined', '1', '"x"', 'T', 'string | number', 'T & string', '[string, number]', '{key: string}', 'T extends string ? T : number', '() => string'];
for (const [i, type] of types.entries()) for (const [j, body] of raw.entries())
 add(`substitution-${i}-${j}`, literal(body + substitution + type + '}' + body));
for (let count = 1; count <= 24; count++)
 add('fragments-' + count, literal(Array.from({ length: count }, (_, i) => 'part' + i + substitution + types[i % types.length] + '}').join('') + 'tail'));
let nested = 'string';
for (let depth = 1; depth <= 8; depth++) { nested = literal('head' + substitution + nested + '}tail'); add('nested-' + depth, nested); }
for (const [i, type] of ['string /* ordinary */', 'string /* } ${ */', 'string // }\n', 'string\n', 'string\u2028'].entries())
 add('child-trivia-' + i, literal('head' + substitution + type + '}tail'));
function normalize(value) {
 if (typeof value === 'bigint' || typeof value === 'number' && !Number.isFinite(value) || value instanceof RegExp) return null;
 if (Array.isArray(value)) return value.map(normalize);
 if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().filter(k => value[k] !== undefined).map(k => [k, normalize(value[k])]));
 return value;
}
const run = (binary, file, args = []) => { const r = spawnSync(binary, [file, ...args], { encoding: 'utf8', timeout: 15000, maxBuffer: 16 * 1024 * 1024 }); assert.ifError(r.error); assert.equal(r.signal, null); assert.ok(r.status === 0 || r.status === 1); return { status: r.status, stdout: r.stdout, stderr: r.stderr }; };
const report = { fullMigrationComplete: false, typescript: ts.version, checkerHashes: Object.fromEntries(Object.entries(checkers).map(([k, p]) => [k, hash(p)])), cases: [], differences: [], exactAstComparisons: 0 };
const directory = mkdtempSync(join(tmpdir(), 'coil-template-types-'));
try {
 for (const { name, source } of cases) {
  const diagnostics = ts.createSourceFile('input.ts', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS).parseDiagnostics;
  assert.equal(diagnostics.length, 0, name + ': oracle syntax rejection');
  const reference = normalize(parse(source, { sourceType: 'module', range: false }));
  const file = join(directory, 'source.ts'); writeFileSync(file, source);
  const entry = { name, source, outputs: {} };
  for (const [backend, binary] of Object.entries(checkers)) {
   const output = run(binary, file); entry.outputs[backend] = output;
   if (output.status !== 0) report.differences.push({ name, backend, source, output });
  }
  if (entry.outputs.ast.status === 0) {
   const output = run(checkers.ast, file, ['--json']); assert.equal(output.status, 0);
   const actual = normalize(JSON.parse(output.stdout)); report.exactAstComparisons++;
   if (!isDeepStrictEqual(actual, reference)) report.differences.push({ name, backend: 'exact-ast', source, actual, expected: reference });
  }
  report.cases.push(entry);
 }
 writeFileSync(reportArg, JSON.stringify(report, null, 2) + '\n');
 assert.equal(report.differences.length, 0, JSON.stringify(report.differences));
 console.log(`${cases.length} independent TypeScript template-type probes pass for AST/HIR with ${report.exactAstComparisons} complete AST comparisons`);
} finally { rmSync(directory, { recursive: true, force: true }); }
