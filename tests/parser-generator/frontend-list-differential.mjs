// Development-only comparison for grammar-owned separated repetition and selection.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { createHash } from 'node:crypto';

const [beforeAstArg, afterAstArg, beforeHirArg, afterHirArg, outputArg] = process.argv.slice(2);
assert.ok(outputArg, 'usage: frontend-list-differential.mjs BASELINE_AST CANDIDATE_AST BASELINE_HIR CANDIDATE_HIR OUTPUT.json');
const binaries = [beforeAstArg, afterAstArg, beforeHirArg, afterHirArg].map(p => resolve(p));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
mkdirSync('target', { recursive: true });
const directory = mkdtempSync(resolve('target/frontend-lists-'));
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
const literals = new Set(['[]', '{}', '[,,]', '[1,,2,]', '{alpha: 1, beta: 2,}', '[...input,]', '{...input, alpha: [1,2]}', '[{alpha:[1,,2]}, [3]]']);
for (let i = 0; i < 240; i++) literals.add(expression());
for (const text of ['[1,2]', '{alpha: 1, beta: 2}', '[...input]', '{...input}']) {
  literals.add(text.slice(0, -1));
  literals.add(text.slice(1));
  literals.add(text.replace(',', ';;'));
  literals.add(text.replace('...', '. . .'));
}
for (const text of ['{,}', '{a: 1,,b: 2}', '[1 2]', '[;]', '{a:}', '{a 1}', '[..input]', '[...,]', '[1,,', '{a:[1,2],b:{c:}}']) literals.add(text);
const cases = [...literals].map(literal => {
  let valid = true;
  try { new Function('const pattern = ' + literal + ';'); } catch { valid = false; }
  return { literal, valid };
});
function run(binary, ast) {
  const result = spawnSync(binary, [file, ast ? '--json' : '--dump-ir'], { encoding: 'utf8', timeout: 10_000, maxBuffer: 4 * 1024 * 1024 });
  assert.ifError(result.error);
  assert.equal(result.signal, null);
  assert.ok(result.status === 0 || result.status === 1, `${binary}: status ${result.status}\n${result.stderr}`);
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}
let accepted = 0;
const report = { differences: [], independentDifferences: [], nodeVersion: process.version, binaries: binaries.map(path => ({ path, sha256: hash(readFileSync(path)) })), cases: [] };
for (const { literal, valid } of cases) {
  const source = `const pattern = ${literal};\n`;
  writeFileSync(file, source);
  const baselineAst = run(binaries[0], true), candidateAst = run(binaries[1], true);
  if (JSON.stringify(candidateAst) !== JSON.stringify(baselineAst)) report.differences.push({ kind: "AST", literal, expected: baselineAst, actual: candidateAst });
  const baselineHir = run(binaries[2], false), candidateHir = run(binaries[3], false);
  if (JSON.stringify(candidateHir) !== JSON.stringify(baselineHir)) report.differences.push({ kind: "HIR", literal, expected: baselineHir, actual: candidateHir });
  if ((candidateAst.status === 0) !== valid) report.independentDifferences.push({ literal, expected: valid, actual: candidateAst.status === 0 });
  if (candidateAst.status === 0) accepted++;
  report.cases.push({ literal, category: literal.startsWith('[') ? 'array' : literal.startsWith('{') ? 'object' : 'scalar', sourceHash: hash(source), accepted: candidateAst.status === 0, astHash: hash(JSON.stringify(candidateAst)), hirHash: hash(JSON.stringify(candidateHir)), ...(valid === undefined ? {} : { independentJsAcceptance: valid }) });
}
report.accepted = accepted;
report.rejected = cases.length - accepted;
writeFileSync(outputArg, JSON.stringify(report, null, 2) + '\n');
console.log(`${cases.length} generated list cases: ${report.differences.length} exact AST/HIR differences, ${report.independentDifferences.length} JavaScript acceptance differences (${accepted} accepts, ${cases.length - accepted} rejects)`);
for (const difference of report.differences.slice(0, 8)) console.log(JSON.stringify(difference));
if (report.differences.length || report.independentDifferences.length) process.exitCode = 1;
else rmSync(directory, { recursive: true, force: true });
