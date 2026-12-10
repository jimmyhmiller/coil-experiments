// Development-only integration check for repeated generated scalar recognition.
// Long words exercise loop allocation/lifetimes and byte extents, not just one
// successful character-class call. No source is executed by the JS oracle.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { createHash } from 'node:crypto';
assert.equal(typeof vm.SourceTextModule, 'function', 'run with node --experimental-vm-modules');
const [beforeAst, afterAst, beforeHir, afterHir, output] = process.argv.slice(2);
assert.ok(output, 'usage: long-identifiers.mjs BASE_AST CAND_AST BASE_HIR CAND_HIR REPORT.json');
const binaries = [beforeAst, afterAst, beforeHir, afterHir].map(path => resolve(path));
const hash = input => createHash('sha256').update(input).digest('hex');
mkdirSync('target', { recursive: true });
const directory = mkdtempSync(resolve('target/long-identifiers-'));
const file = join(directory, 'fixture.ts');
const report = { nodeVersion: process.version, sourceType: 'module',
  binaries: binaries.map(path => ({ path, sha256: hash(readFileSync(path)) })), cases: [], differences: [], failures: [] };
for (const [label, name] of [
  ['greek', 'π'.repeat(200000)],
  ['astral', '𐐀'.repeat(100000)],
  ['combining', 'a' + '́'.repeat(150000)],
  ['mixed', 'aπ'.repeat(100000)],
]) {
  const source = `const ${name} = 1; ${name};\n`;
  new vm.SourceTextModule(source);
  writeFileSync(file, source);
  const results = binaries.map((binary, index) => {
    const result = spawnSync(binary, [file, index < 2 ? '--json' : '--dump-ir'], {
      encoding: 'utf8', timeout: 60000, maxBuffer: 8 * 1024 * 1024,
    });
    if (result.error || result.signal || result.status !== 0) report.failures.push({ label, binary, status: result.status, signal: result.signal, error: result.error?.message, stderr: result.stderr });
    return { status: result.status, signal: result.signal, stdout: result.stdout || '', stderr: result.stderr || '' };
  });
  for (const index of [0, 2]) if (JSON.stringify(results[index]) !== JSON.stringify(results[index + 1])) report.differences.push({ label, kind: index === 0 ? 'AST' : 'HIR', baseline: hash(JSON.stringify(results[index])), candidate: hash(JSON.stringify(results[index + 1])) });
  for (const index of [0, 1]) if (results[index].status === 0 && !results[index].signal) {
    const tree = JSON.parse(results[index].stdout);
    assert.equal(tree.body[0].declarations[0].id.name, name, `${label}: declared identifier truncated or changed`);
    assert.equal(tree.body[1].expression.name, name, `${label}: reference identifier truncated or changed`);
  }
  report.cases.push({ label, sourceBytes: Buffer.byteLength(source), codepointsPerName: [...name].length,
    sourceHash: hash(source), results: results.map(result => ({ status: result.status, signal: result.signal, outputHash: hash(result.stdout) })) });
}
writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
console.log(`${report.cases.length} long-identifier AST/HIR cases: ${report.differences.length} exact differences, ${report.failures.length} native failures`);
if (report.differences.length || report.failures.length) process.exitCode = 1;
else rmSync(directory, { recursive: true, force: true });
