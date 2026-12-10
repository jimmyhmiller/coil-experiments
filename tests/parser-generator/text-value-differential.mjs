// Development oracle: the host JavaScript parser supplies UTF-16 string values.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdtempSync,mkdirSync,rmSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
const root=resolve('.'),compiler=resolve(process.env.COIL_COMPILER||'target/parser-compile-memory/toolchain-codegen-workspace/bin/coil');
const cases=[];
function add(source,identifier=false){
 const value=Function('"use strict"; return "'+source+'";')();
 cases.push({source,identifier,units:Array.from({length:value.length},(_,i)=>value.charCodeAt(i))});
}
for(let unit=0;unit<65536;unit++)add('\\u'+unit.toString(16).padStart(4,'0'));
for(let scalar=65536;scalar<=1114111;scalar+=251){
 const raw=String.fromCodePoint(scalar),hi=raw.charCodeAt(0).toString(16),lo=raw.charCodeAt(1).toString(16);
 add(raw);add('\\u{'+scalar.toString(16)+'}');add('\\u'+hi+'\\u'+lo);
}
for(const word of ['a','π','𐐀','a\\u0062','a\\u{03c0}','a\\u{000000000000000000061}','\\u0069f'])add(word,true);
let seed=0x7392a14f;
const random=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return(seed>>>1)%n;};
const pieces=['text','π','𐐀','\\u{10400}','\\ud801\\udc00','\\uD800','\\uDFFF','\\x00','\\0','\\r','\\n','\\t','\\v','\\b','\\f','\\"',"\\'",'\\\\','\\a','\\π','\\\n','\\\r\n','\\\u2028','\\\u2029'];
for(let i=0;i<4096;i++)add(Array.from({length:random(16)},()=>pieces[random(pieces.length)]).join(''));
add('');
const sources=[],records=[],units=[];let size=0;
for(const item of cases){const prefix=Buffer.from('@! '),source=Buffer.from(item.source),suffix=Buffer.from('!unparsed');sources.push(prefix,source,suffix);const start=size+prefix.length;records.push(start,source.length,item.identifier?1:0,units.length,item.units.length);units.push(...item.units);size+=prefix.length+source.length+suffix.length;}
const recordOffset=Math.ceil(size/4)*4,unitOffset=recordOffset+records.length*4,buffer=Buffer.alloc(unitOffset+units.length*2);
Buffer.concat(sources).copy(buffer);records.forEach((n,i)=>buffer.writeUInt32LE(n,recordOffset+i*4));units.forEach((n,i)=>buffer.writeUInt16LE(n,unitOffset+i*2));
mkdirSync('target/parser-migration-resumed',{recursive:true});const dir=mkdtempSync(join(root,'target/text-value-differential-')),data=join(dir,'cases.bin'),file=join(dir,'check.coil');writeFileSync(data,buffer);
writeFileSync(file,`(module text-value-differential)
(import "coil.primitive" :as p)
(import "experiments.react-hir-frontend.text-value" :as text)
(extern fopen [(ptr i8) (ptr i8)] (-> (ptr i8)))
(extern fread [(ptr u8) i64 i64 (ptr i8)] (-> i64))
(extern fclose [(ptr i8)] (-> i32))
(extern malloc [i64] (-> (ptr u8)))
(extern free [(ptr u8)] (-> void))
(deftest independently-decoded-utf16-values
 (let [file (fopen c"${data}" c"rb") bytes (malloc ${buffer.length})
       records (p/cast (ptr u32) (p/index bytes ${recordOffset}))
       expected (p/cast (ptr u16) (p/index bytes ${unitOffset})) (mut index) 0]
  (assert (!= (p/cast i64 file) 0)) (assert (!= (p/cast i64 bytes) 0))
  (assert (= (fread bytes 1 ${buffer.length} file) ${buffer.length}))
  (assert (= (fclose file) (cast i32 0)))
  (loop (if (>= (load index) ${cases.length}) (break)
   (let [record (p/index records (* (load index) 5))
         start (cast i64 (load record)) size (cast i64 (load (p/index record 1)))
         identifier (!= (load (p/index record 2)) (cast u32 0))
         first (cast i64 (load (p/index record 3))) count (cast i64 (load (p/index record 4)))
         (mut state) (text/cursor (slice::new [u8] bytes ${size}) start (+ start size) identifier)
         (mut at) 0]
    (loop (let [unit (text/next! (mut state))]
      (assert (.valid unit))
      (if (not (.present unit)) (break)
       (do (assert (< (load at) count))
           (assert (= (.value unit) (load (p/index expected (+ first (load at))))))
           (set! at (+ (load at) 1))))))
    (assert (= (load at) count)) (set! index (+ (load index) 1)))))
  (free bytes)))
`);
const r=spawnSync(compiler,['test',file,'--jobs','1','--meta-opt=0','-O0','--debug-checks','--sanitize=address'],{cwd:join(root,'src/experiments/react-hir-frontend'),encoding:'utf8',timeout:300000,maxBuffer:2*1024*1024});
assert.ifError(r.error);assert.equal(r.signal,null);assert.equal(r.status,0,`retained ${dir}\n${r.stdout}\n${r.stderr}`);
writeFileSync('target/parser-migration-resumed/text-value-differential-results.json',JSON.stringify({cases:cases.length,codeUnits:units.length,allIndividualUtf16Units:true,rawAndEscapedSupplementaryScalars:true,nonzeroOffsets:true,boundedContents:true,asan:true,oracle:'host strict JavaScript parser UTF-16 charCodeAt',nodeVersion:process.version,seed:'0x7392a14f',compilerHash:createHash('sha256').update(readFileSync(compiler)).digest('hex'),dataHash:createHash('sha256').update(buffer).digest('hex')},null,2)+'\n');
console.log(`${cases.length} semantic text values (${units.length} UTF-16 units) match the host JavaScript parser under ASAN`);rmSync(dir,{recursive:true,force:true});
