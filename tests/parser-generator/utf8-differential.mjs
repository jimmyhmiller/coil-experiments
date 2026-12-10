// Development-only oracle: the platform's fatal UTF-8 decoder is independent
// of the compiler's scalar-interval-to-byte-PEG lowering algorithm.
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';

const packageRoot = fileURLToPath(new URL('../../src/experiments/parser-generator/', import.meta.url));
const project = fileURLToPath(new URL('../../', import.meta.url));
const compilerArg = process.env.COIL_COMPILER || 'coil';
const compiler = compilerArg.includes('/') ? resolve(compilerArg) : compilerArg;
const bounds = [[0, 1114111], [0, 127], [128, 2047], [2048, 65535],
  [65536, 1114111], [55294, 57345], [880, 1023], [128512, 128591],
  [160, 160], [8192, 8202], [2047, 2048], [65535, 65536]];
let seed = 0x8f2a701d;
const random = n => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return (seed >>> 1) % n; };
const scalar = n => n < 55296 || n > 57343;
while (bounds.length < 24) {
  let a = random(1114112), b = random(1114112);
  if (scalar(a) && scalar(b)) bounds.push([Math.min(a, b), Math.max(a, b)]);
}
const cases = new Map();
const add = bytes => cases.set(Buffer.from(bytes).toString('hex'), Buffer.from(bytes));
for (let a = 0; a < 256; a++) {
  add([a]);
  if (a >= 192 && a <= 223) for (let b = 0; b < 256; b++) add([a, b]);
}
add([]);
for (const point of [0, 127, 128, 2047, 2048, 55295, 57344, 65535, 65536, 1114111,
  ...bounds.flat()]) {
  for (let n = Math.max(0, point - 2); n <= Math.min(1114111, point + 2); n++) {
    if (scalar(n)) add(Buffer.from(String.fromCodePoint(n)));
  }
}
for (let i = 0; i < 2048; i++) {
  const point = random(1114112);
  if (scalar(point)) add(Buffer.from(String.fromCodePoint(point)));
  add(Array.from({ length: random(5) }, () => random(256)));
}
for (const a of [224, 237, 239, 240, 244, 245, 255]) {
  for (const b of [0, 127, 128, 143, 144, 159, 160, 191, 192, 255]) {
    for (const c of [0, 128, 191, 255]) {
      add([a, b, c]); add([a, b, c, 128]);
    }
  }
}
add(Buffer.from('αΩ')); add(Buffer.from('😀!')); add([239, 187, 191]);
const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const bytes = [], records = [];
let validScalars = 0;
for (const input of cases.values()) {
  let codepoint = -1;
  try { const points = [...decoder.decode(input)]; if (points.length === 1) codepoint = points[0].codePointAt(0); }
  catch (error) { assert.ok(error instanceof TypeError); }
  if (codepoint >= 0) validScalars++;
  let mask = 0;
  bounds.forEach(([a, b], i) => { if (a <= codepoint && codepoint <= b) mask = (mask | (1 << i)) >>> 0; });
  records.push(bytes.length, input.length, mask); bytes.push(...input);
}
const forms = ['(module utf8-differential)', '(import "coil.primitive" :as p)',
  '(import "experiments.parser-generator.generator" :as generator :use [define-parser define-recognizer])',
  '(import "experiments.parser-generator.runtime" :as runtime)',
  `(defn inputs [] (-> (ptr u8)) (p/cast (ptr u8) (p/alloc-static (array u8 ${bytes.length}) [${bytes.join(' ')}])))`,
  `(defn records [] (-> (ptr u32)) (p/cast (ptr u32) (p/alloc-static (array u32 ${records.length}) [${records.join(' ')}])))`];
forms.push(`(defn reference-goals [(tree Code) (prefix Code) (low Code) (high Code)] (-> Code)
  (let [expression (generator/utf8-interval (p/code-int low) (p/code-int high))]
    ; Return both policies' declarations from the same unoptimized byte PEG.
    \`(do ~(generator/define-parser tree \`root \`[(root (seq ~expression (end)))])
           ~(generator/define-recognizer prefix \`root \`[(root (seq ~expression (end)))]))))`);
for (const [i, [a, b]] of bounds.entries()) {
  forms.push(`(reference-goals reference-tree-${i} reference-prefix-${i} ${a} ${b})`);
  forms.push(`(define-parser tree-${i} root [(root (seq (choice (utf8-range ${a} ${b})) (end)))])`);
  forms.push(`(define-recognizer prefix-${i} root [(root (seq (choice (utf8-range ${a} ${b})) (end)))])`);
  forms.push(`(deftest interval-${i}
    (let [nodes (p/cast (ptr runtime/Node) (p/alloc-stack (array runtime/Node 1)))
          reference-nodes (p/cast (ptr runtime/Node) (p/alloc-stack (array runtime/Node 1))) (mut index) 0]
      (loop (if (>= (load index) ${cases.size}) (break)
        (let [record (p/index (records) (* (load index) 3))
              length (cast i64 (load (p/index record 1)))
              input (slice::new [u8] (p/index (inputs) (cast i64 (load record))) length)
              expected (!= (p/iand (load (p/index record 2)) (cast u32 ${2 ** i})) (cast u32 0))
              tree (tree-${i} input nodes 1 8) prefix (prefix-${i} input 0 8)
              reference-tree (reference-tree-${i} input reference-nodes 1 8)
              reference-prefix (reference-prefix-${i} input 0 8)]
          (assert (= (.ok tree) (.ok reference-tree)))
          (assert (= (.consumed tree) (.consumed reference-tree)))
          (assert (= (.error tree) (.error reference-tree)))
          (assert (= (.offset tree) (.offset reference-tree)))
          (assert (= (.count tree) (.count reference-tree)))
          (assert (= (.ok prefix) (.ok reference-prefix)))
          (assert (= (.consumed prefix) (.consumed reference-prefix)))
          (assert (= (.error prefix) (.error reference-prefix)))
          (assert (= (.offset prefix) (.offset reference-prefix)))
          (assert (= (.count prefix) (.count reference-prefix)))
          (assert (= (.ok tree) expected)) (assert (= (.ok prefix) expected))
          (assert (= (.count prefix) 0))
          (assert (= (.error tree) (if expected runtime/OK runtime/SYNTAX)))
          (assert (= (.error prefix) (if expected runtime/OK runtime/SYNTAX)))
          (assert (= (.count tree) (if expected 1 0)))
          (if expected (do (assert (= (.consumed prefix) length))
                          (assert (= (.start nodes) 0)) (assert (= (.end nodes) length))
                          (assert (= (.rule nodes) (.rule reference-nodes)))
                          (assert (= (.next nodes) (.next reference-nodes)))) 0)
          (set! index (+ (load index) 1)))))))`);
}
mkdirSync(join(project, 'target'), { recursive: true });
const directory = mkdtempSync(join(project, 'target/utf8-differential-'));
const file = join(directory, 'differential.coil');
writeFileSync(file, forms.join('\n') + '\n');
const result = spawnSync(compiler, ['test', file, '--jobs', '1', '--meta-opt=0', '-O0'], { cwd: project, encoding: 'utf8', timeout: 120_000, maxBuffer: 2 * 1024 * 1024 });
assert.ifError(result.error);
assert.equal(result.status, 0, `UTF-8 differential failed; source retained at ${file}\n${result.stdout}\n${result.stderr}`);
const report = { nodeVersion: process.version, oracle: 'TextDecoder utf-8 fatal, BOM preserved',
  seed: '0x8f2a701d', ranges: bounds, inputs: cases.size, validSingleScalars: validScalars,
  invalidOrNotSingleScalar: cases.size - validScalars, comparisonsPerPolicy: cases.size * bounds.length,
  policies: ['CST', 'recognizer'], exactBytePegReference: true, referenceFields: ['ok','consumed','error','offset','count'] };
writeFileSync(join(project, 'target/generic-parser-migration/utf8-differential-results.json'), JSON.stringify(report, null, 2) + '\n');
console.log(`${bounds.length} scalar intervals × ${cases.size} byte inputs: ${cases.size * bounds.length} comparisons per policy agree with fatal TextDecoder`);
rmSync(directory, { recursive: true, force: true });
