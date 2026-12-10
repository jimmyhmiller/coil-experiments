// Development-only oracle: compressed pinned data + platform UTF-8 decoding,
// compared with the generated grammar's range lowering and PEG recognition.
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';
import { identifierData, referenceMember } from './generate-identifier-grammar.mjs';
const project = fileURLToPath(new URL('../../', import.meta.url));
const arg = process.env.COIL_COMPILER || 'coil';
const compiler = arg.includes('/') ? resolve(arg) : arg;
const cases = new Map();
const add = input => cases.set(Buffer.from(input).toString('hex'), Buffer.from(input));
for (let point = 0; point < 256; point++) add(Buffer.from(String.fromCodePoint(point)));
for (const [a, b] of [...identifierData.starts, ...identifierData.continues]) {
  for (const point of [a - 1, a, a + 1, Math.floor((a + b) / 2), b - 1, b, b + 1]) {
    if (point >= 0 && point <= 1114111 && (point < 55296 || point > 57343)) add(Buffer.from(String.fromCodePoint(point)));
  }
}
let seed = 0x17d1c1a5;
const random = n => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return (seed >>> 1) % n; };
for (let index = 0; index < 4096; index++) {
  const point = random(1114112);
  if (point < 55296 || point > 57343) add(Buffer.from(String.fromCodePoint(point)));
  if (index < 1024) add(Array.from({ length: random(5) }, () => random(256)));
}
for (const input of ['π!', 'αΩ', '𐐀x', '😀', '́', '‌', '‍', ' ', '﻿']) add(Buffer.from(input));
for (const input of [[], [192, 128], [224, 128, 128], [237, 160, 128], [244, 144, 128, 128], [240, 159, 152]]) add(input);
const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const bytes = [], records = [];
let starts = 0, continues = 0;
for (const input of cases.values()) {
  let point = -1, length = 0;
  for (let count = 1; count <= Math.min(4, input.length); count++) {
    try {
      const text = [...decoder.decode(input.subarray(0, count))];
      if (text.length === 1) { point = text[0].codePointAt(0); length = count; break; }
    } catch (error) { assert.ok(error instanceof TypeError); }
  }
  const start = referenceMember(point, false), continuation = referenceMember(point, true);
  starts += Number(start); continues += Number(continuation);
  records.push(bytes.length, input.length, Number(start) | Number(continuation) << 1, length);
  bytes.push(...input);
}
const source = `(module identifier-class-differential)
(import "coil.primitive" :as p)
(import "experiments.react-hir-frontend.tsx-grammar" :as grammar)
(import "experiments.parser-generator.generator" :as generator)
(import "experiments.parser-generator.runtime" :as runtime)
(defn define-scalar [(name Code) (rule Code)] (-> Code)
  (generator/define-recognizer name \`scalar
    \`[(scalar (seq (ahead (range 128 255)) (ref ~rule))) ~@(grammar/identifier-rules--rules)]))
(define-scalar start-scalar start)
(define-scalar continue-scalar continuation)
(deftest identifier-classes-preserve-pinned-data-and-byte-spans
  (let [bytes (p/cast (ptr u8) (p/alloc-static (array u8 ${bytes.length}) [${bytes.join(' ')}]))
        records (p/cast (ptr u32) (p/alloc-static (array u32 ${records.length}) [${records.join(' ')}]))
        (mut index) 0]
    (loop (if (>= (load index) ${cases.size}) (break)
      (let [record (p/index records (* (load index) 4))
            input (slice::new [u8] (p/index bytes (cast i64 (load record))) (cast i64 (load (p/index record 1))))
            mask (load (p/index record 2)) length (cast i64 (load (p/index record 3)))
            start (start-scalar input 0 8) continuation (continue-scalar input 0 8)]
        (assert (= (.ok start) (!= (p/iand mask (cast u32 1)) (cast u32 0))))
        (assert (= (.ok continuation) (!= (p/iand mask (cast u32 2)) (cast u32 0))))
        (assert (= (.count start) 0)) (assert (= (.count continuation) 0))
        (assert (= (.error start) (if (.ok start) runtime/OK runtime/SYNTAX)))
        (assert (= (.error continuation) (if (.ok continuation) runtime/OK runtime/SYNTAX)))
        (if (.ok start) (assert (= (.consumed start) length)) 0)
        (if (.ok continuation) (assert (= (.consumed continuation) length)) 0)
        (set! index (+ (load index) 1)))))))
`;
mkdirSync(join(project, 'target'), { recursive: true });
const directory = mkdtempSync(join(project, 'target/identifier-classes-'));
const file = join(directory, 'differential.coil');
writeFileSync(file, source);
const result = spawnSync(compiler, ['test', file], { cwd: project, encoding: 'utf8', timeout: 120_000, maxBuffer: 2 * 1024 * 1024 });
assert.ifError(result.error);
assert.equal(result.status, 0, `identifier class differential failed; retained ${file}\n${result.stdout}\n${result.stderr}`);
writeFileSync(join(project, 'target/generic-parser-migration/identifier-class-results.json'), JSON.stringify({
  sourceHash: identifierData.sourceHash, unicodeVersion: '15.1', nodeVersion: process.version,
  nodeUnicodeVersion: process.versions.unicode, inputs: cases.size, comparisons: cases.size * 2,
  acceptedStart: starts, acceptedContinue: continues, startIntervals: identifierData.starts.length,
  continueIntervals: identifierData.continues.length,
  oracle: 'pinned compressed data membership and fatal TextDecoder prefix decoding'
}, null, 2) + '\n');
console.log(`${cases.size} raw byte inputs, ${cases.size * 2} start/continue grammar comparisons preserve pinned Unicode data and byte spans`);
rmSync(directory, { recursive: true, force: true });
