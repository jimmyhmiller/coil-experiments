// Independent development oracle: ordered anchored host regexes, not the Coil
// grammar or generated rule graph. Checks both prefix and full-buffer APIs.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';
const project=fileURLToPath(new URL('../../',import.meta.url));
const argument=process.env.COIL_COMPILER||'coil',compiler=argument.includes('/')?resolve(argument):argument;
const spaces=[null,/^[ \t]+/u,0],lines=[null,/^(?:\r\n|\r|\n)/u,1];
const grammars=[
 [spaces,lines,[1,/^[0-9]+/u],[2,/^[A-Za-z_\u0370-\u03ff][A-Za-z_0-9\u0370-\u03ff]*/u],[3,/^(?:==|[+*/()-])/u]],
 [spaces,lines,[100,/^"(?:[^"\\\x00-\x1f]|\\(?:["\\/bfnrt]|u[0-9a-fA-F]{4}))*"/u],
  [101,/^-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?(?![0-9A-Za-z._])/u],
  [102,/^(?:true|false|null)(?![0-9A-Za-z_])/u],[103,/^[{}\[\],:]/u]],
 [[null,/^#[^\r\n]*/u,2],spaces,lines,[-10,/^[A-Za-z_][A-Za-z_0-9-]*/u],[-11,/^[0-9]+/u],
  [-12,/^"(?:[^"\\\r\n]|\\[^\r\n])*"/u],[-13,/^[=;]/u]],
];
function reference(input,id){
 const text=Buffer.from(input).toString('utf8'),tokens=[];
 let at=0,flags=0;
 while(at<text.length){
  let found=false;
  for(const[kind,regex,skipFlags]of grammars[id]){
   const match=regex.exec(text.slice(at));if(!match)continue;
   assert.ok(match[0].length>0);const start=Buffer.byteLength(text.slice(0,at));at+=match[0].length;
   if(kind===null)flags|=skipFlags;
   else{tokens.push([kind,start,Buffer.byteLength(text.slice(0,at)),flags]);flags=0;}
   found=true;break;
  }
  if(!found)return{ok:false,consumed:Buffer.byteLength(text.slice(0,at)),tokens,flags};
 }
 return{ok:true,consumed:Buffer.byteLength(text),tokens,flags};
}
const inputs=new Set(['',' ','\t\r\n','x','π + 12','a-b','a==b','true','trueX','false','null','null0',
 '# comment\r\nx=1\n','x = "hello";','x = "escaped\\n";','"raw\nline"','"\\x61"','"\\u0061"',
 '"\\ud800"','"😀"','"\\u{61}"','01','1e+','-1.5e-2','[true, false, null, 12]',
 '{"π": [1, -2, 3.5e+2]}','x😀','a\\u0061','x y','"unclosed','abcdef?', '?\nx=1']);
let seed=0x10493ac7;
const random=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return(seed>>>1)%n;};
const pieces=['x','word','a-b','π','Ω','12','0','01','-1.2e3','true','null','==','+','-','*','/',
 '(',')','[',']','{','}',':',',','=',';',' ','\t','\r','\n','\r\n','# note','"value"','"a\\n"',
 '"\\u0061"','"bad\\x61"','"','\\','?','😀',' ','﻿'];
for(let i=0;i<2048;i++)inputs.add(Array.from({length:random(16)},()=>pieces[random(pieces.length)]).join(''));
const gaps=[' ','\t','\r\n','\n  '],calcAtoms=['name','πΩ3','_value','1234','0','==','+','-','*','/','(',')'];
for(let i=0;i<512;i++){
 inputs.add(Array.from({length:1+random(20)},()=>calcAtoms[random(calcAtoms.length)]).join(gaps[random(gaps.length)]));
 const value={key:i,text:['π😀','quote"slash\\','line\nvalue','\u0000','\ud800'][random(5)],values:[random(10000),true,null,random(2)?-1.25e-7:1e22]};
 const json='\r\n'+JSON.stringify(value,null,random(2)?2:undefined)+'\n ';
 assert.doesNotThrow(()=>JSON.parse(json));inputs.add(json);
 const assignments=Array.from({length:1+random(8)},(_,n)=>`${['port','user-name','_path'][random(3)]}${n}${gaps[random(2)]}=${gaps[random(2)]}${random(2)?String(random(10000)):JSON.stringify('text # π '+i)};`);
 inputs.add('# generated\r\n'+assignments.join(random(2)?'\n':' # note\r\n')+'\n');
}
const bytes=[],records=[],expected=[];
let accepts=0,rejects=0,largest=0;
for(const input of inputs)for(let id=0;id<3;id++){
 const encoded=Buffer.from(input),result=reference(input,id);bytes.push(33,33);const begin=bytes.length;
 const tokenStart=expected.length/4;for(const[kind,start,end,flags]of result.tokens)expected.push(kind,begin+start,begin+end,flags);
 records.push(id,begin,encoded.length,Number(result.ok),begin+result.consumed,tokenStart,result.tokens.length,result.flags);
 bytes.push(...encoded,97,122);largest=Math.max(largest,encoded.length);
 accepts+=Number(result.ok);rejects+=Number(!result.ok);
}
mkdirSync(join(project,'target/generic-parser-migration'),{recursive:true});
const dir=mkdtempSync(join(project,'target/tokenizer-differential-')),dataFile=join(dir,'cases.bin'),file=join(dir,'differential.coil');
const aligned=Math.ceil(bytes.length/4)*4,buffer=Buffer.alloc(aligned+records.length*4+expected.length*4);
Buffer.from(bytes).copy(buffer);records.forEach((v,i)=>buffer.writeUInt32LE(v,aligned+i*4));
expected.forEach((v,i)=>i%4===0?buffer.writeInt32LE(v,aligned+records.length*4+i*4):buffer.writeUInt32LE(v,aligned+records.length*4+i*4));
writeFileSync(dataFile,buffer);
const source=`(module tokenizer-differential)
(import "coil.primitive" :as p)
(import "experiments.parser-generator.lexer-examples" :as examples)
(import "experiments.parser-generator.tokenizer" :as tokenizer)
(import "experiments.parser-generator.runtime" :as runtime)
(extern fopen [(ptr i8) (ptr i8)] (-> (ptr i8)))
(extern fread [(ptr u8) i64 i64 (ptr i8)] (-> i64))
(extern fclose [(ptr i8)] (-> i32))
(extern malloc [i64] (-> (ptr u8)))
(extern free [(ptr u8)] (-> void))
(defn scan [(id u32) (source (slice u8)) (start i64) (tokens (ptr tokenizer/Token))] (-> tokenizer/ScanResult)
 (cond (= id (cast u32 0)) (examples/calculator-scan source start tokens ${largest+1} 16)
       (= id (cast u32 1)) (examples/json-scan source start tokens ${largest+1} 16)
       :else (examples/configuration-scan source start tokens ${largest+1} 16)))
(defn one [(id u32) (source (slice u8)) (start i64)] (-> tokenizer/Lexeme)
 (cond (= id (cast u32 0)) (examples/calculator source start 16)
       (= id (cast u32 1)) (examples/json source start 16)
       :else (examples/configuration source start 16)))
(deftest independently-generated-lexical-streams
 (let [file (fopen c"${dataFile}" c"rb") bytes (malloc ${buffer.length})
       records (p/cast (ptr u32) (p/index bytes ${aligned}))
       expected (p/cast (ptr u32) (p/index bytes ${aligned+records.length*4}))
       tokens (p/cast (ptr tokenizer/Token) (p/alloc-stack (array tokenizer/Token ${largest+1})))
       (mut index) 0]
  (assert (!= (p/cast i64 file) 0)) (assert (!= (p/cast i64 bytes) 0))
  (assert (= (fread bytes 1 ${buffer.length} file) ${buffer.length}))
  (assert (= (fclose file) (cast i32 0)))
  (loop (if (>= (load index) ${records.length/8}) (break)
   (let [record (p/index records (* (load index) 8)) id (load record)
         begin (cast i64 (load (p/index record 1))) size (cast i64 (load (p/index record 2)))
         ok (!= (load (p/index record 3)) (cast u32 0)) consumed (cast i64 (load (p/index record 4)))
         first (cast i64 (load (p/index record 5))) count (cast i64 (load (p/index record 6)))
         flags (cast u64 (load (p/index record 7))) source (slice::new [u8] bytes (+ begin size))
         result (scan id source begin tokens) (mut at) begin (mut item) 0]
    (assert (= (.ok result) ok)) (assert (= (.error result) (if ok runtime/OK runtime/SYNTAX)))
    (assert (= (.count result) count)) (assert (= (.consumed result) consumed))
    (assert (= (.trailing-flags result) flags))
    (loop (if (>= (load item) count) (break)
     (let [want (p/index expected (* (+ first (load item)) 4)) actual (p/index tokens (load item))
           prefix (one id source (load at))
           kind (cast i64 (load (p/cast (ptr i32) want))) start (cast i64 (load (p/index want 1)))
           end (cast i64 (load (p/index want 2))) bits (cast u64 (load (p/index want 3)))]
      (assert (= (.kind actual) kind)) (assert (= (.start actual) start))
      (assert (= (.end actual) end)) (assert (= (.flags actual) bits))
      (assert (.ok prefix)) (assert (not (.eof prefix)))
      (assert (= (.kind prefix) kind)) (assert (= (.start prefix) start))
      (assert (= (.end prefix) end)) (assert (= (.flags prefix) bits))
      (store! at end) (set! item (+ (load item) 1)))))
    (let [last (one id source (load at))]
     (assert (= (.ok last) ok)) (assert (= (.eof last) ok))
     (assert (= (.end last) consumed)) (assert (= (.flags last) flags))
     (if ok 0 (do (assert (>= (.offset last) consumed))
                  (assert (<= (.offset last) (+ begin size))))))
    (set! index (+ (load index) 1)))))
  (free bytes)))
`;
writeFileSync(file,source);
const result=spawnSync(compiler,['test',file,'--jobs','1','--meta-opt=0','-O0','--debug-checks','--sanitize=address'],{cwd:join(project,'src/experiments/parser-generator'),encoding:'utf8',timeout:300000,maxBuffer:2*1024*1024});
assert.ifError(result.error);assert.equal(result.status,0,`retained ${file}\n${result.stdout}\n${result.stderr}`);
writeFileSync(join(project,'target/generic-parser-migration/tokenizer-differential-results.json'),JSON.stringify({lexers:3,inputs:inputs.size,scans:records.length/8,accepted:accepts,rejected:rejects,tokenRecords:expected.length/4,fullScanAndPrefix:true,asan:true,nonzeroOffsets:true,boundedSlices:true,failureOffsetsCompared:false,oracle:'independent ordered anchored host regexes',seed:'0x10493ac7',nodeVersion:process.version},null,2)+'\n');
console.log(`${records.length/8} scans across three independent lexers; acceptance, token metadata, spans, consumed prefixes and trivia flags match with ASan`);
rmSync(dir,{recursive:true,force:true});
