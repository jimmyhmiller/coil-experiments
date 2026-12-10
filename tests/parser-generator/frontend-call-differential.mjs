// Development-only comparison for grammar-owned call arguments, metadata guards and callee spans.
import assert from 'node:assert/strict';
import vm from 'node:vm';
assert.equal(typeof vm.SourceTextModule, 'function', 'run with node --experimental-vm-modules');
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { createHash } from 'node:crypto';

const [beforeAstArg, afterAstArg, beforeHirArg, afterHirArg, outputArg] = process.argv.slice(2);
assert.ok(outputArg, 'usage: frontend-call-differential.mjs BASELINE_AST CANDIDATE_AST BASELINE_HIR CANDIDATE_HIR OUTPUT.json');
const binaries = [beforeAstArg, afterAstArg, beforeHirArg, afterHirArg].map(p => resolve(p));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
mkdirSync('target', { recursive: true });
const directory = mkdtempSync(resolve('target/frontend-calls-'));
const file = join(directory, 'fixture.ts');
let seed = 0x51eaa7ed;
const random = n => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return (seed >>> 8) % n; };
const atoms = ['0', '1', '123', '-2', 'true', 'null', 'input', '"text,comma"', '"escape\\nvalue"'];
function expression(depth = 0) {
  if (depth >= 3 || random(4) === 0) return atoms[random(atoms.length)];
  const array = random(2) === 0, count = random(5), items = [];
  for (let index = 0; index < count; index++) {
    const mode = random(5);
    if (mode === 0) items.push('...input');
    else if (array && mode === 1) items.push('');
    else items.push((array ? '' : 'key' + index + ': ') + expression(depth + 1));
  }
  return (array ? '[' : '{') + items.join(random(2) ? ', ' : ',/*gap*/') + (count && random(2) ? ',' : '') + (array ? ']' : '}');
}
const expressions = new Map();
const add = (literal, category) => expressions.set(literal, category);
for (const callee of ['fn', 'obj.method', 'obj.import', 'imported', '(fn)', '"import"', '123']) {
  for (const args of ['', '1', '1,2,', '...input', '1,...input,{alpha:[1,2]}']) add(callee + '(' + args + ')', 'ordinary');
}
for (const args of ['', '1', '1,...input,', '{alpha:[1,,2]}, other']) {
  add('new Foo(' + args + ')', 'constructor');
  add('fn?.(' + args + ')', 'optional');
  add('import.meta.resolve(' + args + ')', 'module-meta');
}
for (const prefix of ['import', 'import ', 'import/*gap*/', 'import\n']) {
  for (const args of ['', '"module"', '"module",', '"module",{}', '"module",{},other', '...input', '"module",...input', '"module",{with:{type:"json"}},']) add(prefix + '(' + args + ')', 'dynamic-import');
}
for (let index = 0; index < 180; index++) {
  const args = [];
  for (let count = random(5); count > 0; count--) args.push(random(5) === 0 ? '...input' : expression());
  const callee = ['fn', 'obj.method', 'fn?.', 'new Foo', 'import'][random(5)];
  add(callee + '(' + args.join(',/*gap*/') + (args.length && random(2) ? ',' : '') + ')', 'generated');
}
for (const text of ['fn(1+)', 'fn(,)', 'fn(1,,2)', 'fn(...,)', 'fn(1 2)', 'fn(1', 'import("module"', 'import(1+)', '(import)()', '(import)("module")', 'import?.("module")']) add(text, 'malformed-or-keyword-context');
for (const trivia of ['', ' ', '\n', '/*gap*/', '//gap\n', '\u00a0', '\u1680', '\u2000', '\u200a', '\u2028', '\u2029', '\u202f', '\u205f', '\u3000', '\ufeff']) {
  add('import' + trivia + '("module")', 'context-trivia');
  add('import.meta' + trivia + '("module")', 'context-trivia');
  add('import' + trivia + '.' + trivia + 'meta.resolve("module")', 'context-trivia');
  add('(import' + trivia + ')("module")', 'invalid-context');
  add('((import' + trivia + '))("module")', 'invalid-context');
  add('import' + trivia + '?.("module")', 'invalid-context');
  add('import' + trivia + '.metadata()', 'invalid-context');
  add('(import' + trivia + '("module"))()', 'ordinary');
}
const cases = [...expressions].map(([literal, category]) => {
  let valid = true;
  try { new vm.SourceTextModule('const pattern = ' + literal + ';'); }
  catch (error) { if (error instanceof SyntaxError) valid = false; else throw error; }
  return { literal, category, valid };
});
function run(binary, ast) {
  const result = spawnSync(binary, [file, ast ? '--json' : '--dump-ir'], { encoding: 'utf8', timeout: 10_000, maxBuffer: 4 * 1024 * 1024 });
  assert.ifError(result.error);
  assert.equal(result.signal, null);
  assert.ok(result.status === 0 || result.status === 1, `${binary}: status ${result.status}\n${result.stderr}`);
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}
let accepted = 0;
const report = { sourceType: "module", nodeFlags: process.execArgv, differences: [], independentDifferences: [], nodeVersion: process.version, binaries: binaries.map(path => ({ path, sha256: hash(readFileSync(path)) })), cases: [] };
for (const { literal, category, valid } of cases) {
  const source = `const pattern = ${literal};\n`;
  writeFileSync(file, source);
  const baselineAst = run(binaries[0], true), candidateAst = run(binaries[1], true);
  if (JSON.stringify(candidateAst) !== JSON.stringify(baselineAst)) report.differences.push({ kind: "AST", literal, expected: baselineAst, actual: candidateAst });
  const baselineHir = run(binaries[2], false), candidateHir = run(binaries[3], false);
  if (JSON.stringify(candidateHir) !== JSON.stringify(baselineHir)) report.differences.push({ kind: "HIR", literal, expected: baselineHir, actual: candidateHir });
  if ((candidateAst.status === 0) !== valid) report.independentDifferences.push({ literal, expected: valid, baseline: baselineAst.status === 0, actual: candidateAst.status === 0 });
  if (candidateAst.status === 0) accepted++;
  report.cases.push({ literal, category, sourceHash: hash(source), accepted: candidateAst.status === 0, astHash: hash(JSON.stringify(candidateAst)), hirHash: hash(JSON.stringify(candidateHir)), ...(valid === undefined ? {} : { independentJsAcceptance: valid }) });
}
report.accepted = accepted;
report.rejected = cases.length - accepted;
writeFileSync(outputArg, JSON.stringify(report, null, 2) + '\n');
console.log(`${cases.length} generated call cases: ${report.differences.length} exact AST/HIR differences, ${report.independentDifferences.length} JavaScript acceptance differences (${accepted} accepts, ${cases.length - accepted} rejects)`);
for (const difference of report.differences.slice(0, 8)) console.log(JSON.stringify(difference));
for (const difference of report.independentDifferences) console.log(JSON.stringify({ independent: difference }));
if (report.differences.length || report.independentDifferences.length) process.exitCode = 1;
else rmSync(directory, { recursive: true, force: true });
