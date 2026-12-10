// Development-only equivalence check for the grammar-owned regexp source span.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { createHash } from 'node:crypto';

const [beforeAstArg, afterAstArg, beforeHirArg, afterHirArg, outputArg] = process.argv.slice(2);
assert.ok(outputArg, 'usage: frontend-regexp-differential.mjs BASELINE_AST CANDIDATE_AST BASELINE_HIR CANDIDATE_HIR OUTPUT.json');
const binaries = [beforeAstArg, afterAstArg, beforeHirArg, afterHirArg].map(p => resolve(p));
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
mkdirSync('target', { recursive: true });
const directory = mkdtempSync(resolve('target/frontend-regexp-'));
const file = join(directory, 'fixture.ts');
const flags = new Set(['', 'dgimsuy', 'ygmisvd', 'vgiu', 'uigd', 'dgmiyus', 'gyimsvd']);
const alphabet = 'dgimsuvyZX';
function combinations(prefix, depth) {
  flags.add(prefix);
  if (depth) for (const byte of alphabet) combinations(prefix + byte, depth - 1);
}
combinations('', 3);
let seed = 0x91f00d;
const random = n => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed % n; };
for (let i = 0; i < 160; i++) {
  const shuffled = [...'dgimsy' + (i % 2 ? 'u' : 'v')];
  for (let at = shuffled.length - 1; at > 0; at--) {
    const other = random(at + 1);
    [shuffled[at], shuffled[other]] = [shuffled[other], shuffled[at]];
  }
  flags.add(shuffled.join(''));
  flags.add(shuffled.join('') + shuffled[random(shuffled.length)]);
}
const cases = [...flags].map(flag => {
  let valid = true;
  try { new RegExp('a', flag); } catch { valid = false; }
  return { literal: `/a/${flag}`, valid };
});
const patterns = ['a', '[a/b]', '[[]', '[\\]]', 'a\\/b', '\\[x\\]', '[\\/]', 'a[bc]+d', '[]', '[^]', '[', '\\', 'a\nb', 'a\rb', 'a\\\nb', '[a\nb]', '', '*x', '(a|b)', '(unclosed'];
for (const pattern of patterns) for (const flag of ['', 'g', 'uv', 'gg', 'yi']) cases.push({ literal: `/${pattern}/${flag}` });
for (let i = 0; i < 180; i++) {
  let pattern = '';
  const pieces = ['a', 'b', '[x/y]', '\\/', '\\[', '\\]', '[\\]]', '[', ']', '\\', '\n', '\r'];
  for (let j = random(9); j > 0; j--) pattern += pieces[random(pieces.length)];
  cases.push({ literal: `/${pattern}/${['', 'gi', 'u', 'vv', 'uv', 'Z'][random(6)]}` });
}
function run(binary, ast) {
  const result = spawnSync(binary, [file, ast ? '--json' : '--dump-ir'], { encoding: 'utf8', timeout: 10_000, maxBuffer: 4 * 1024 * 1024 });
  assert.ifError(result.error);
  assert.equal(result.signal, null);
  assert.ok(result.status === 0 || result.status === 1, `${binary}: status ${result.status}\n${result.stderr}`);
  return { status: result.status, stdout: result.stdout, stderr: result.stderr };
}
let accepted = 0;
const report = { binaries: binaries.map(path => ({ path, sha256: hash(readFileSync(path)) })), cases: [] };
for (const { literal, valid } of cases) {
  const source = `const pattern = ${literal};\n`;
  writeFileSync(file, source);
  const baselineAst = run(binaries[0], true), candidateAst = run(binaries[1], true);
  assert.deepEqual(candidateAst, baselineAst, `regexp AST/diagnostic differs: ${JSON.stringify(literal)}; source retained at ${file}`);
  const baselineHir = run(binaries[2], false), candidateHir = run(binaries[3], false);
  assert.deepEqual(candidateHir, baselineHir, `regexp HIR/diagnostic differs: ${JSON.stringify(literal)}; source retained at ${file}`);
  if (valid !== undefined) assert.equal(candidateAst.status === 0, valid, `flag acceptance differs from RegExp: ${literal}`);
  if (candidateAst.status === 0) accepted++;
  report.cases.push({ sourceHash: hash(source), accepted: candidateAst.status === 0, astHash: hash(JSON.stringify(candidateAst)), hirHash: hash(JSON.stringify(candidateHir)), ...(valid === undefined ? {} : { independentFlagAcceptance: valid }) });
}
report.accepted = accepted;
report.rejected = cases.length - accepted;
writeFileSync(outputArg, JSON.stringify(report, null, 2) + '\n');
console.log(`${cases.length} generated regexp AST/HIR outputs and diagnostics identical; ${flags.size} flag cases agree with RegExp (${accepted} accepts, ${cases.length - accepted} rejects)`);
rmSync(directory, { recursive: true, force: true });
