// Development-only differential against the pinned TypeScript template scanner.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdtempSync, mkdirSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';
import { createHash } from 'node:crypto';
const project = fileURLToPath(new URL('../../', import.meta.url));
const require = createRequire(new URL('../../benchmarks/typescript-ast-oracle/package.json', import.meta.url));
const ts = require('typescript');
assert.equal(ts.version, '6.0.3');
const compilerArg = process.env.COIL_COMPILER || 'coil';
const compiler = compilerArg.includes('/') ? resolve(compilerArg) : compilerArg;
const decoder = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });
const inputs = new Map();
const add = (mode, value) => { const bytes = Buffer.from(value); inputs.set(`${mode}:${bytes.toString('hex')}`, { mode, bytes }); };
function oracle(mode, bytes) {
 const text = bytes.toString('utf8');
 const scanner = ts.createScanner(ts.ScriptTarget.Latest, true, ts.LanguageVariant.Standard, text, () => {});
 let kind = scanner.scan();
 if (mode % 2) {
  if (kind !== ts.SyntaxKind.CloseBraceToken) return [0, 0, 0];
  kind = scanner.reScanTemplateToken(mode >= 2);
 } else if (scanner.getTokenPos() !== 0) return [0, 0, 0];
 const result = kind === ts.SyntaxKind.NoSubstitutionTemplateLiteral || kind === ts.SyntaxKind.TemplateTail ? 1
  : kind === ts.SyntaxKind.TemplateHead || kind === ts.SyntaxKind.TemplateMiddle ? 2 : 0;
 if (!result || scanner.isUnterminated() || (mode < 2 && (scanner.getTokenFlags() & ts.TokenFlags.ContainsInvalidEscape))) return [0, 0, 0];
 const start = Buffer.byteLength(text.slice(0, scanner.getTokenPos()));
 const end = Buffer.byteLength(text.slice(0, scanner.getTextPos()));
 try { decoder.decode(bytes.subarray(0, end)); } catch (error) { assert.ok(error instanceof TypeError); return [0, 0, 0]; }
 return [result, start, end];
}
const slash = String.fromCharCode(92), newline = String.fromCharCode(10);
const escaped = text => slash + text;
for (let mode = 0; mode < 4; mode++) {
 const opener = mode % 2 ? '}' : String.fromCharCode(96);
 for (let byte = 0; byte < 256; byte++) {
  add(mode, Buffer.from([opener.charCodeAt(0), byte, 96]));
  add(mode, Buffer.from([opener.charCodeAt(0), 92, byte, 96]));
 }
 const bodies = ['', 'a', 'π😀', String.fromCharCode(0), newline, String.fromCharCode(13, 10), String.fromCodePoint(8232, 8233),
  escaped('$' + '{raw}'), slash.repeat(2) + '$' + '{value}', escaped(String.fromCharCode(96)),
  ...['8', 'xZZ', 'u{}', 'u{d800}', 'u{10ffff}', 'u{110000}'].map(escaped), slash + String.fromCharCode(13, 10)];
 for (const body of bodies) for (const ending of [String.fromCharCode(96), '$' + '{next', '']) add(mode, opener + body + ending);
 for (const n of [0, 1, 0xd800, 0x10ffff, 0x110000]) for (const zeros of ['', '0'.repeat(12), '0'.repeat(256)]) add(mode, opener + escaped('u{') + zeros + n.toString(16) + '}' + String.fromCharCode(96));
 for (const bad of [[192, 128], [237, 160, 128], [244, 144, 128, 128], [240, 159, 152]]) add(mode, [opener.charCodeAt(0), ...bad, 96]);
 for (const text of ['', 'plain', ' ' + String.fromCharCode(96) + 'x' + String.fromCharCode(96), ' /* open', '  /*c*/ }tail$' + '{next', '//c' + newline + '}tail' + String.fromCharCode(96), String.fromCodePoint(160) + '}tail' + String.fromCharCode(96)]) add(mode, text);
}
let seed = 0x74e1a;
const random = n => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed % n; };
const parts = ['a', '$', '{', '}', String.fromCharCode(96), slash, 'é', '😀', newline, String.fromCharCode(13), ...['n', '0', '8', 'x41', 'xZ', 'u{10ffff}', 'u{110000}', 'uD800', '$' + '{', String.fromCharCode(96)].map(escaped)];
for (let n = 0; n < 4096; n++) {
 const mode = n % 4; let body = '';
 for (let i = 0, count = random(12); i < count; i++) body += parts[random(parts.length)];
 add(mode, (mode % 2 ? '}' : String.fromCharCode(96)) + body + [String.fromCharCode(96), '$' + '{next', ''][random(3)]);
}
const data = [], records = []; let accepted = 0;
for (const { mode, bytes } of inputs.values()) {
 const [kind, start, end] = oracle(mode, bytes); accepted += Number(kind > 0);
 data.push(33, 33); const begin = data.length;
 data.push(...bytes); records.push(mode, begin, bytes.length, kind, start, end); data.push(125, 36, 123, 96);
}
mkdirSync(join(project, 'target/generic-parser-migration'), { recursive: true });
const directory = mkdtempSync(join(project, 'target/template-prefix-'));
const path = join(directory, 'cases.bin'), file = join(directory, 'differential.coil');
const aligned = Math.ceil(data.length / 4) * 4, fixture = Buffer.alloc(8 + aligned + records.length * 4);
fixture.writeUInt32LE(data.length, 0); fixture.writeUInt32LE(inputs.size, 4); Buffer.from(data).copy(fixture, 8);
records.forEach((v, i) => fixture.writeUInt32LE(v, 8 + aligned + i * 4)); writeFileSync(path, fixture);
writeFileSync(file, `(module template-prefix-differential)
(import "coil.primitive" :as p)
(import "experiments.react-hir-frontend.template-lexer" :as grammar)
(import "experiments.parser-generator.runtime" :as runtime)
(extern fopen [(ptr i8) (ptr i8)] (-> (ptr i8)))
(extern fclose [(ptr i8)] (-> i32))
(extern fread [(ptr u8) i64 i64 (ptr i8)] (-> i64))
(extern malloc [i64] (-> (ptr u8)))
(extern free [(ptr u8)] (-> void))
(extern printf [(ptr i8) ...] (-> i32))
(deftest template-prefixes
 (let [file (fopen c"${path}" c"rb") header (p/cast (ptr u32) (p/alloc-stack (array u32 2)))]
  (assert (!= (p/cast i64 file) 0))
  (assert (= (fread (p/cast (ptr u8) header) 1 8 file) 8))
  (assert (= (cast i64 (load header)) ${data.length}))
  (assert (= (cast i64 (load (p/index header 1))) ${inputs.size}))
  (let [bytes (malloc ${aligned + records.length * 4}) records (p/cast (ptr u32) (p/index bytes ${aligned})) (mut index) 0]
   (assert (!= (p/cast i64 bytes) 0))
   (assert (= (fread bytes 1 ${aligned + records.length * 4} file) ${aligned + records.length * 4}))
   (assert (= (fclose file) (cast i32 0)))
   (loop (if (>= (load index) ${inputs.size}) (break)
    (let [record (p/index records (* (load index) 6)) mode (load record)
          begin (cast i64 (load (p/index record 1))) size (cast i64 (load (p/index record 2)))
          kind (cast i64 (load (p/index record 3))) start (cast i64 (load (p/index record 4))) end (cast i64 (load (p/index record 5)))
          source (slice::new [u8] bytes (+ begin size))
          item (cond (= mode (cast u32 0)) (grammar/head source begin 128)
                     (= mode (cast u32 1)) (grammar/tail source begin 128)
                     (= mode (cast u32 2)) (grammar/tagged-head source begin 128)
                     :else (grammar/tagged-tail source begin 128))
          matched (and (.ok item) (not (.eof item)))]
     (if (or (!= matched (> kind 0)) (and matched (or (!= (.kind item) kind) (!= (.start item) (+ begin start)) (!= (.end item) (+ begin end)))))
       (printf c"DIFF index=%lld mode=%u begin=%lld size=%lld expected-kind=%lld expected-start=%lld expected-end=%lld actual-ok=%d actual-kind=%lld actual-start=%lld actual-end=%lld error=%lld\\n"
         (load index) mode begin size kind start end (if matched (cast i32 1) (cast i32 0)) (.kind item) (- (.start item) begin) (- (.end item) begin) (.error item)) 0)
     (assert (= matched (> kind 0)))
     (if matched (do (assert (= (.kind item) kind)) (assert (= (.start item) (+ begin start))) (assert (= (.end item) (+ begin end)))) 0)
     (assert (>= (.offset item) begin)) (assert (<= (.offset item) (+ begin size)))
     (set! index (+ (load index) 1)))))
   (free bytes))))
`);
const result = spawnSync(compiler, ['test', file, '--jobs', '1', '--meta-opt=0', '-O0', '--debug-checks', '--sanitize=address'], { cwd: join(project, 'src/experiments/react-hir-frontend'), encoding: 'utf8', timeout: 1200000, maxBuffer: 2 * 1024 * 1024 });
assert.ifError(result.error); assert.equal(result.status, 0, `template-prefix differential failed; retained ${file}\n${result.stdout}\n${result.stderr}`);
writeFileSync(join(project, 'target/generic-parser-migration/template-prefix-results.json'), JSON.stringify({ inputs: inputs.size, accepted, seed: '0x74e1a', typescriptVersion: ts.version, typescriptHash: createHash('sha256').update(readFileSync(require.resolve('typescript'))).digest('hex'), asan: true, absoluteOffsets: true, boundedSlices: true, failureOffsetsCompared: false, oracle: 'pinned TypeScript scanner template tokens/flags, fatal UTF-8 validation of the recognized prefix' }, null, 2) + '\n');
console.log(`${inputs.size} template-prefix comparisons pass with ASan (${accepted} accepted), exact kinds/bounds and bounded slices`);
rmSync(directory, { recursive: true, force: true });
