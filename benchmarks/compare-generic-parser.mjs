#!/usr/bin/env node
// Compare the archived fast frontend against its generic migration. Both
// binaries must be built with the same pinned compiler, CPU and LLVM flags.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cpus } from 'node:os';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);
const [baselineArg, candidateArg, baselineCheckArg, candidateCheckArg, outputArg] = process.argv.slice(2);
if (!baselineArg || !candidateArg || !baselineCheckArg || !candidateCheckArg || !outputArg) {
  throw Error('usage: compare-generic-parser.mjs BASELINE CANDIDATE BASELINE_CHECK CANDIDATE_CHECK OUTPUT.json');
}
const baseline = resolve(baselineArg), candidate = resolve(candidateArg);
const baselineCheck = resolve(baselineCheckArg), candidateCheck = resolve(candidateCheckArg);
const output = resolve(outputArg), work = dirname(output);
mkdirSync(work, { recursive: true });
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const run = (exe, args) => execFileSync(exe, args, { encoding: 'utf8', timeout: 60_000, maxBuffer: 256 * 1024 * 1024 });
function check(exe, file, json = false) {
  try { return { status: 0, text: run(exe, [file, ...(json ? ['--json'] : [])]) }; }
  catch (error) { if (error.status !== 1) throw error; return { status: 1, text: String(error.stdout) }; }
}
const proof = {
  date: new Date().toISOString(), cpu: cpus()[0].model,
  baselineBinaryHash: hash(readFileSync(baseline)), candidateBinaryHash: hash(readFileSync(candidate)),
  baselineCheckerHash: hash(readFileSync(baselineCheck)), candidateCheckerHash: hash(readFileSync(candidateCheck)),
  fixtures: [], cases: [], correctnessCases: [], status: 'in-progress',
  harnessHash: hash(readFileSync(fileURLToPath(import.meta.url))),
};
try {
// Do this before timing. Count success only after exact output equality, not
// just equal exit codes or node counts. Invalid diagnostics must also agree.
for (const [directory, valid] of [['benchmarks/react-hir-syntax-fixtures', true], ['benchmarks/react-hir-invalid-syntax-fixtures', false]]) {
  for (const name of readdirSync(directory).filter(name => /\.(js|jsx|ts|tsx)$/.test(name)).sort()) {
    const file = resolve(directory, name);
    const before = check(baselineCheck, file, valid), after = check(candidateCheck, file, valid);
    assert.equal(before.status, valid ? 0 : 1, `baseline fixture status: ${name}`);
    assert.deepEqual(after, before, `exact AST/diagnostic difference: ${name}`);
    proof.fixtures.push({ file: `${directory}/${name}`, valid, sourceHash: hash(readFileSync(file)), outputHash: hash(before.text) });
  }
}
console.log(`${proof.fixtures.length} fixture outputs/diagnostics identical`);
const patterns = {
  js: '{ function compute(input) { let x = input + 10; while (x > 0) { x = x - 1; } if (x === 0) { return foo.state({value: [x, input]}); } else { return bar(input); } } }\n',
  ts: '{ function compute<T>(input: T, count: number): T { let x: number = count + 10; while (x > 0) { x = x - 1; } if (x === 0) { return input; } else { return input; } } }\n',
  tsx: '{ function View(input: Props) { const count: number = input.count + 10; return <Panel count={count}><Label text="value" />{input.children}</Panel>; } }\n',
  'js-strings': '{ const value = { \'alpha\': "text\\nvalue", "beta": \'other\\tvalue\', normal: ["plain", "escaped\\u0061"] }; }\n',
  'js-numbers': '{ const value = [0, 1, 10, 1234, 1_000, 1.25, 1e2, 0xff, 0b101n, 0o77, 123456789012345n]; }\n',
  'tsx-strings': '{ const value = <Panel label="plain" other=\'a\\b\' third="line&#10;value" />; }\n',
  'js-conditionals': '{ function choose(input, fallback) { const value = input ? (fallback ? 1 : 2) : (input + 1 ? 3 : 4); return value; } }\n',
  'js-regexp': '{ const pattern = /a[b/c]+\\/d/giu; const matched = pattern.test(input); }\n',
  'js-lists': '{ const list = [1,,...input, { alpha: 2, ...other },]; }\n',
  'js-calls': '{ const a = fn(1, ...input, {alpha: 2}); const b = new Foo(a); const c = import("runtime", {with: {type: "json"}}); }\n',
  'js-unicode-identifiers': '{ const π = 1; const café = π + 2; const 𐐀 = café; const á = 𐐀 + π; fn(π, café, 𐐀, á); }\n',
};
// This valid source was discovered while adding the Unicode workload. The
// archived baseline cannot parse it, so it cannot supply paired timings. Keep
// it as a mandatory independent correctness case, rather than dropping it.
const unicodePropertySource = '{ const π = 1; const café = π + 2; const 𐐀 = café; const á = 𐐀 + π; obj.π(π, café); }\n';
new Function(unicodePropertySource); // Syntax-only; never invoke the function.
const unicodePropertyFile = resolve(work, 'correctness.unicode-property.js');
writeFileSync(unicodePropertyFile, unicodePropertySource);
const propertyBefore = check(baselineCheck, unicodePropertyFile, true);
const propertyAfter = check(candidateCheck, unicodePropertyFile, true);
let propertyCorrect = false;
if (propertyAfter.status === 0) {
  const call = JSON.parse(propertyAfter.text).body[0].body.at(-1).expression;
  propertyCorrect = call.type === 'CallExpression' && call.callee.type === 'MemberExpression'
    && call.callee.computed === false && call.callee.object.name === 'obj'
    && call.callee.property.name === 'π' && call.arguments[0].name === 'π'
    && call.arguments[1].name === 'café';
}
proof.correctnessCases.push({ mode: 'unicode-property', source: unicodePropertySource,
  sourceHash: hash(unicodePropertySource), expectedAcceptance: true,
  independentOracle: 'Function syntax-only compilation and expected member/call names',
  baseline: propertyBefore, candidate: propertyAfter, candidateCorrect: propertyCorrect });
proof.additionalCorrectnessRequirementMet = proof.correctnessCases.every(entry => entry.candidateCorrect);
console.log('Retained Unicode-property correctness case: ' + (propertyCorrect ? 'PASS' : 'FAIL'));
const samples = Number(process.env.GENERIC_BENCH_SAMPLES || 9);
assert.ok(Number.isInteger(samples) && samples >= 3);
proof.samples = samples;
proof.minimumRatio = Number(process.env.GENERIC_BENCH_MIN_RATIO || 1);
assert.ok(Number.isFinite(proof.minimumRatio) && proof.minimumRatio > 0);
for (const [mode, pattern] of Object.entries(patterns)) {
  const source = pattern.repeat(1000), file = resolve(work, `fixture.${mode}`);
  writeFileSync(file, source);
  const expected = check(baselineCheck, file, true);
  assert.equal(expected.status, 0);
  assert.deepEqual(check(candidateCheck, file, true), expected, `benchmark AST differs: ${mode}`);
  const timings = { baseline: [], candidate: [] };
  let reference;
  for (let sample = 0; sample < samples; sample++) {
    for (const who of sample % 2 ? ['candidate', 'baseline'] : ['baseline', 'candidate']) {
      const text = run(who === 'baseline' ? baseline : candidate, [file]);
      const match = text.match(/size=(\d+) rounds=(\d+) ns=(\d+).*checksum=(\d+).*json-bytes=(\d+) tree-hash=(\d+)/s);
      assert.ok(match, text);
      const [, bytes, rounds, elapsed, checksum, jsonBytes, treeHash] = match;
      assert.equal(Number(bytes), Buffer.byteLength(source));
      assert.equal(Number(rounds), 1000);
      const signature = { checksum, jsonBytes, treeHash };
      if (!reference) reference = signature;
      assert.deepEqual(signature, reference, `${mode}: timed parser output differs`);
      timings[who].push(Number(elapsed));
    }
  }
  const median = xs => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
  const ratio = median(timings.baseline) / median(timings.candidate);
  proof.cases.push({ mode, sourceHash: hash(source), bytes: Buffer.byteLength(source), timings, ratio, reference });
  writeFileSync(output, JSON.stringify(proof, null, 2) + '\n');
  console.log(`${mode}: candidate/baseline throughput ${ratio.toFixed(4)}x`);
}
proof.status = 'complete';
proof.performanceRequirementMet = proof.cases.every(entry => entry.ratio >= proof.minimumRatio);
writeFileSync(output, JSON.stringify(proof, null, 2) + '\n');
console.log(`Full measurements: ${output}`);
console.log(`Point-estimate target ${proof.minimumRatio.toFixed(3)}x on every workload: ${proof.performanceRequirementMet ? 'PASS' : 'FAIL'}`);
console.log('Additional Unicode correctness gate: ' + (proof.additionalCorrectnessRequirementMet ? 'PASS' : 'FAIL'));
if (!proof.performanceRequirementMet || !proof.additionalCorrectnessRequirementMet) process.exitCode = 1;
} catch (error) {
  proof.status = 'failed';
  proof.performanceRequirementMet = false;
  proof.failure = { message: error.message, stack: error.stack };
  writeFileSync(output, JSON.stringify(proof, null, 2) + '\n');
  throw error;
}
