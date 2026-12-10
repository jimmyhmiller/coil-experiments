// Development-only independent prefix oracle. The production recognizer is
// generated entirely from raw-name's declarative PEG rules.
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';
import { identifierData, referenceMember } from './generate-identifier-grammar.mjs';
const project = fileURLToPath(new URL('../../', import.meta.url));
const argument = process.env.COIL_COMPILER || 'coil';
const compiler = argument.includes('/') ? resolve(argument) : argument;
const word = process.argv.includes('--word');
const token = word || process.argv.includes('--token');
const escapes = token || process.argv.includes('--escapes');
const stem = word ? 'word-token' : token ? 'identifier-token' : escapes ? 'escaped-identifier-name' : 'identifier-name';
const digits = String.raw`[0-9](?:_?[0-9])*`;
// A dot/exponent opener commits to that numeric component. A backtracking
// regex must not retreat to "1" when "1.5n" or "1.foo" is invalid.
const decimal = String.raw`(?:(?:0|[1-9](?:_?[0-9])*)(?:\.(?:${digits})?|(?!\.))|\.${digits})(?:[eE][+-]?${digits}|(?![eE]))`;
const numericPrefix = new RegExp(String.raw`^(?:0[xX][0-9A-Fa-f](?:_?[0-9A-Fa-f])*n?|0[bB][01](?:_?[01])*n?|0[oO][0-7](?:_?[0-7])*n?|(?:0|[1-9](?:_?[0-9])*)n|${decimal})(?![0-9A-Za-z_$\\\x80-\xff])`);
const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const inputs = new Map();
const add = input => { const bytes = Buffer.from(input); inputs.set(bytes.toString('hex'), bytes); };
const asciiStart = point => point === 36 || point === 95 || point >= 65 && point <= 90 || point >= 97 && point <= 122;
const start = point => asciiStart(point) || referenceMember(point, false);
const continuation = point => asciiStart(point) || point >= 48 && point <= 57 || referenceMember(point, true);
function prefix(bytes) {
  let offset = 0;
  while (offset < bytes.length) {
    if (escapes && bytes[offset] === 92) {
      if (bytes[offset + 1] !== 117) return offset;
      let end = offset + 2, point = 0, digits = 0;
      const braced = bytes[end] === 123;
      if (braced) end++;
      const digit = byte => byte >= 48 && byte <= 57 ? byte - 48 : byte >= 65 && byte <= 70 ? byte - 55 : byte >= 97 && byte <= 102 ? byte - 87 : -1;
      while (end < bytes.length && digit(bytes[end]) >= 0 && (braced || digits < 4)) {
        point = point * 16 + digit(bytes[end++]); digits++;
        if (point > 1114111) return offset;
      }
      if (braced ? digits === 0 || bytes[end++] !== 125 : digits !== 4) return offset;
      if (!(offset === 0 ? start : continuation)(point)) return offset;
      offset = end; continue;
    }
    let matched = false;
    for (let width = 1; width <= Math.min(4, bytes.length - offset); width++) {
      try {
        const points = [...decoder.decode(bytes.subarray(offset, offset + width))];
        if (points.length !== 1) continue;
        if (!(offset === 0 ? start : continuation)(points[0].codePointAt(0))) return offset;
        offset += width; matched = true; break;
      } catch (error) { assert.ok(error instanceof TypeError); }
    }
    if (!matched) break;
  }
  return offset;
}
if (escapes) {
  for (const [a, b] of [[0, 127], ...identifierData.starts, ...identifierData.continues]) {
    for (const point of [a - 1, a, b, b + 1]) if (point >= 0 && point <= 1114111) {
      const hex = point.toString(16);
      const spellings = [`\\u{${hex}}`, `\\u{000${hex.toUpperCase()}}`];
      if (point <= 65535) spellings.push(`\\u${hex.padStart(4, '0')}`, `\\u${hex.padStart(4, '0').toUpperCase()}`);
      for (const spelling of spellings) { add(spelling + 'x!'); add('a' + spelling + 'z!'); }
    }
  }
  for (const text of ['\\', '\\u', '\\u0', '\\u00', '\\u000', '\\U0061', '\\x61', '\\u{}', '\\u{0}', '\\u{000000061}', '\\u{000000000000000000000000000000000000000000000000061}', '\\u{110000}', '\\u{FFFFFFFFFFFFFFFF}', '\\u{61', '\\u{g}', '\\u{61x}', '\\uD801\\uDC00', '\\u{D800}', '\\u0030', '\\u{200c}', '\\u{200d}', '\\u0061\\u0030', 'π\\u0061𐐀', '\\u0069f']) {
    add(text); add('a' + text); add(text + '!');
  }
}
for (const name of ['', 'x', '$', '_', 'π', 'café', '𐐀', 'á', 'a‌‍', '́', '0x', '😀', '\\u0061']) {
  for (const tail of ['', '!', ' ', '.', ' next', ' next', '﻿next', '\\u0062', '😀']) add(name + tail);
}
for (let byte = 0; byte < 256; byte++) { add([byte]); add([97, byte, 122]); }
for (const [a, b] of [...identifierData.starts, ...identifierData.continues]) {
  for (const point of [a - 1, a, b, b + 1]) {
    if (point >= 0 && point <= 1114111 && (point < 55296 || point > 57343)) {
      const scalar = String.fromCodePoint(point); add(scalar + 'x!'); add('a' + scalar + 'z!');
    }
  }
}
let seed = 0x501c2a79;
const random = n => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return (seed >>> 1) % n; };
for (let i = 0; i < 2048; i++) {
  const bytes = Array.from({ length: random(20) }, () => random(256));
  add(bytes); add([97, ...bytes]);
}
for (const malformed of [[192, 128], [224, 128, 128], [237, 160, 128], [244, 144, 128, 128], [240, 159, 152]]) {
  add(malformed); add([97, ...malformed]);
}
const bytes = [], records = [];
if(word){
  const numeric=['0','00','0123','0n','00n','123n','0xff','0XAf_Ffn','0b1010_0101n','0o7_7',
    '.25','1.','1.e2','1e+2','1e-2','1e1_2','1e+','1__2','1_','1._2','0x','0b2','0x1_n','1.5n','-1'];
  for(let i=0;i<512;i++)numeric.push(`${random(100000)}.${random(10000)}e${i%2?'+':'-'}${random(100)}`);
  for(const number of numeric)for(const tail of['',';','!','+2','.3','a','_','π','😀','\\u0061'])add(number+tail);
}
let accepted = 0, complete = 0;
let independentAcceptedNames = 0;
for (const input of inputs.values()) {
  const identifierLength = prefix(input);
  const numberLength = word ? (numericPrefix.exec(input.toString('latin1'))?.[0].length ?? 0) : 0;
  const length = numberLength || identifierLength;
  accepted += Number(length > 0); complete += Number(length > 0 && length === input.length);
  if (escapes && identifierLength > 0) {
    const spelling = decoder.decode(input.subarray(0, identifierLength));
    // Property names admit keywords, unlike IdentifierReference. Syntax only:
    // never execute input. Newer Unicode versions cannot invalidate old names.
    assert.doesNotThrow(() => new Function(`return ({${spelling}: 0})`), spelling);
    independentAcceptedNames++;
  }
  // Every input has a nonzero absolute offset and a bounded slice ending before
  // a valid identifier suffix, catching accidental reads beyond the slice.
  bytes.push(33, 33); const begin = bytes.length;
  const tokenLength = length > 0 && length < input.length &&
    (input[length] === 92 || input[length] >= 128) ? 0 : length;
  bytes.push(...input); records.push(begin, input.length, token ? tokenLength : length,
    numberLength > 0 ? 3 : tokenLength > 0 && input.subarray(0, tokenLength).every(byte => byte < 128 && byte !== 92) ? 1 : 2); bytes.push(97, 122);
}
mkdirSync(join(project, 'target/generic-parser-migration'), { recursive: true });
const directory = mkdtempSync(join(project, 'target/identifier-names-'));
const file = join(directory, 'differential.coil');
const dataFile = join(directory, 'cases.bin');
const alignedBytes = Math.ceil(bytes.length / 4) * 4;
const fixture = Buffer.alloc(8 + alignedBytes + records.length * 4);
fixture.writeUInt32LE(bytes.length, 0); fixture.writeUInt32LE(inputs.size, 4);
Buffer.from(bytes).copy(fixture, 8);
records.forEach((value, index) => fixture.writeUInt32LE(value, 8 + alignedBytes + index * 4));
writeFileSync(dataFile, fixture);
const source = `(module identifier-name-differential)
(import "coil.primitive" :as p)
(import "experiments.react-hir-frontend.identifier-lexer" :as grammar)
(import "experiments.react-hir-frontend.tsx-grammar" :as spec)
(import "experiments.parser-generator.generator" :as generator)
(import "experiments.parser-generator.runtime" :as runtime)
${token ? '' : `(defn define-prefix [(name Code)] (-> Code)
  (generator/define-recognizer name \`prefix
    \`[(prefix (seq ${escapes ? '' : '(not (lit "\\\\"))'} (ref start)
                    (many (seq ${escapes ? '' : '(not (lit "\\\\"))'} (ref continuation)))))
       ~@(spec/identifier-rules--rules)]))
(define-prefix generated-prefix)`}
(extern fopen [(ptr i8) (ptr i8)] (-> (ptr i8)))
(extern fclose [(ptr i8)] (-> i32))
(extern fread [(ptr u8) i64 i64 (ptr i8)] (-> i64))
(extern malloc [i64] (-> (ptr u8)))
(extern free [(ptr u8)] (-> void))
(extern printf [(ptr i8) ...] (-> i32))
(deftest complete-raw-identifier-prefixes
 (let [file (fopen c"${dataFile}" c"rb")
       header (p/cast (ptr u32) (p/alloc-stack (array u32 2)))]
  (assert (!= (p/cast i64 file) 0))
  (assert (= (fread (p/cast (ptr u8) header) 1 8 file) 8))
  (assert (= (cast i64 (load header)) ${bytes.length}))
  (assert (= (cast i64 (load (p/index header 1))) ${inputs.size}))
  (let [bytes (malloc ${alignedBytes + records.length * 4})
       records (p/cast (ptr u32) (p/index bytes ${alignedBytes}))
       (mut index) 0]
  (assert (!= (p/cast i64 bytes) 0))
  (assert (= (fread bytes 1 ${alignedBytes + records.length * 4} file) ${alignedBytes + records.length * 4}))
  (assert (= (fclose file) (cast i32 0)))
  (loop (if (>= (load index) ${inputs.size}) (break)
   (let [record (p/index records (* (load index) 4))
         begin (cast i64 (load record)) size (cast i64 (load (p/index record 1)))
         length (cast i64 (load (p/index record 2)))
         input (slice::new [u8] bytes (+ begin size))
         result (${word ? 'grammar/word' : token ? 'grammar/identifier' : 'generated-prefix'} input begin 16)]
    (if (!= (.ok result) ${token ? '(or (= size 0) (> length 0))' : '(> length 0)'})
        (printf c"DIFF index=%lld begin=%lld size=%lld expected-length=%lld ok=%lld end=%lld error=%lld offset=%lld\\n"
                (load index) begin size length (if (.ok result) (cast i64 1) (cast i64 0))
                (.${token ? 'end' : 'consumed'} result) (.error result) (.offset result)) 0)
    (assert (= (.ok result) ${token ? '(or (= size 0) (> length 0))' : '(> length 0)'}))
    ${token ? '(assert (= (.eof result) (= size 0)))\n    (if (> length 0) (assert (= (.kind result) (cast i64 (load (p/index record 3))))) 0)' : '(assert (= (.count result) 0))'}
    (assert (= (.error result) (if ${token ? '(or (= size 0) (> length 0))' : '(> length 0)'} runtime/OK runtime/SYNTAX)))
    (if (.ok result) (assert (= (.${token ? 'end' : 'consumed'} result) (+ begin length))) 0)
    (set! index (+ (load index) 1)))))
  (free bytes))))
`;
writeFileSync(file, source);
const result = spawnSync(compiler, ['test', file, '--jobs', '1', '--meta-opt=0', '-O0', '--debug-checks', '--sanitize=address'], { cwd: join(project, 'src/experiments/parser-generator'), encoding: 'utf8', detached: true, timeout: 1200_000, maxBuffer: 2 * 1024 * 1024 });
if (result.error?.code === 'ETIMEDOUT') { try { process.kill(-result.pid, 'SIGTERM'); } catch (error) { if (error.code !== 'ESRCH') throw error; } }
assert.ifError(result.error);
assert.equal(result.status, 0, `identifier name differential failed; retained ${file}\n${result.stdout}\n${result.stderr}`);
writeFileSync(join(project, `target/generic-parser-migration/${stem}-results.json`), JSON.stringify({
  sourceHash: identifierData.sourceHash, unicodeVersion: '15.1', nodeVersion: process.version,
  seed: '0x501c2a79', escapes, token, word, inputs: inputs.size, acceptedPrefixes: accepted, acceptedWholeNames: complete, independentAcceptedNames,
  nonzeroOffsets: true, boundedSlices: true, asan: true,
  oracle: word ? 'pinned identifier membership/escape decoding plus independent anchored numeric regex and raw-byte boundary checks' : 'pinned compressed membership, independent ASCII predicates and fatal TextDecoder',
  numericValuesCompared: false,
  integration: token ? 'production identifier cursor uses generated lexer; legacy tape and other lexical paths remain' : escapes ? 'used for frontend member-name membership' : 'standalone raw-name rule; frontend member grammar additionally admits escapes'
}, null, 2) + '\n');
console.log(`${inputs.size} ${escapes ? 'raw/escaped' : 'raw'} identifier prefix comparisons pass with ASan, absolute offsets and bounded slices`);
rmSync(directory, { recursive: true, force: true });
