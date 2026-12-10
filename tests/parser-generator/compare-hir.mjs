import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';

const [beforeArg, afterArg, outputArg] = process.argv.slice(2);
assert.ok(beforeArg && afterArg && outputArg, 'usage: compare-hir.mjs BASELINE CANDIDATE OUTPUT.json');
const before = resolve(beforeArg), after = resolve(afterArg);
const hash = value => createHash('sha256').update(value).digest('hex');
const report = { state: 'running', baselineHash: hash(readFileSync(before)), candidateHash: hash(readFileSync(after)), fixtures: [], differences: [], runtimeFailures: [], baselineClassificationDifferences: [], candidateClassificationDifferences: [] };
const save = () => writeFileSync(outputArg, JSON.stringify(report, null, 2) + '\n');
save();
function run(binary, file, valid) {
  const result = spawnSync(binary, [file, ...(valid ? ['--dump-ir'] : [])], { encoding: 'utf8', timeout: 15_000, maxBuffer: 16 * 1024 * 1024 });
  return { status: result.status, stdout: result.stdout, stderr: result.stderr,
    signal: result.signal, error: result.error ? String(result.error) : null };
}
const executed = result => !result.error && result.signal === null && (result.status === 0 || result.status === 1);
for (const [directory, valid] of [['benchmarks/react-hir-syntax-fixtures', true], ['benchmarks/react-hir-invalid-syntax-fixtures', false]]) {
  for (const name of readdirSync(directory).filter(name => /\.(js|jsx|ts|tsx)$/.test(name)).sort()) {
    const file = resolve(directory, name);
    const expected = run(before, file, valid), actual = run(after, file, valid);
    for (const [backend, result] of [['baseline', expected], ['candidate', actual]])
      if (!executed(result)) report.runtimeFailures.push({ file, backend, result });
    if (!executed(expected) || !executed(actual)) {
      report.fixtures.push({ file: `${directory}/${name}`, valid, sourceHash: hash(readFileSync(file)), executionComplete: false });
      save();
      continue;
    }
    if(expected.status!==(valid?0:1))report.baselineClassificationDifferences.push({file,valid,status:expected.status});
    if(actual.status!==(valid?0:1))report.candidateClassificationDifferences.push({file,valid,status:actual.status});
    if (JSON.stringify(actual) !== JSON.stringify(expected)) {
      report.differences.push({ file: `${directory}/${name}`, valid, expected, actual });
    }
    report.fixtures.push({ file: `${directory}/${name}`, valid, sourceHash: hash(readFileSync(file)), outputHash: hash(JSON.stringify(actual)) });
    save();
  }
}
report.state = 'terminal';
save();
console.log(`${report.fixtures.length} HIR outputs/invalid diagnostics compared; ${report.differences.length} exact differences`);
console.log(`${report.baselineClassificationDifferences.length} baseline and ${report.candidateClassificationDifferences.length} candidate fixture-classification disagreements retained`);
console.log(`${report.runtimeFailures.length} execution failures retained separately`);
for (const difference of report.differences) console.log(JSON.stringify(difference));
if (report.differences.length||report.runtimeFailures.length||report.baselineClassificationDifferences.length||report.candidateClassificationDifferences.length) process.exitCode = 1;
