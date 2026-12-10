// Development-only string-prefix oracle. Boundary discovery is independent of
// escape validity; Node strict syntax validates the discovered literal. Invalid
// UTF-8 is rejected explicitly because the production byte API expects UTF-8.
import assert from 'node:assert/strict';
import{readFileSync,writeFileSync,mkdtempSync,mkdirSync,rmSync}from'node:fs';
import{spawnSync}from'node:child_process';
import{fileURLToPath}from'node:url';
import{join,resolve}from'node:path';
import{createHash}from'node:crypto';
const project=fileURLToPath(new URL('../../',import.meta.url));
const arg=process.env.COIL_COMPILER||'coil',compiler=arg.includes('/')?resolve(arg):arg;
const decoder=new TextDecoder('utf-8',{fatal:true,ignoreBOM:true});
const inputs=new Map(),add=x=>{const b=Buffer.from(x);inputs.set(b.toString('hex'),b);};
function prefix(b){
 if(b[0]!==34&&b[0]!==39)return 0;
 for(let at=1;at<b.length;at++){
  if(b[at]===92){at++;continue;}
  if(b[at]===b[0]){
   try{const text=decoder.decode(b.subarray(0,at+1));new Function('"use strict";return ('+text+');');return at+1;}
   catch(error){assert.ok(error instanceof SyntaxError||error instanceof TypeError);return 0;}
  }
 }
 return 0;
}
for(const q of['"',"'"]){
 for(let byte=0;byte<256;byte++){add(Buffer.from([q.charCodeAt(0),byte,q.charCodeAt(0)]));add(Buffer.from([q.charCodeAt(0),92,byte,q.charCodeAt(0)]));}
 for(const point of[0,1,9,10,127,255,2047,55295,55296,56319,56320,57343,65535,65536,1114111,1114112,0xffffffff]){
  const h=point.toString(16);for(const zero of['','000000000000','0'.repeat(256)])add(q+'\\u{'+zero+h+'}'+q);
  if(point<=65535)add(q+'\\u'+h.padStart(4,'0')+q);
 }
 for(const body of['','ascii','café 😀','  ','\\ \\ ','\\\n','\\\r','\\\r\n','\\0;','\\01','\\8','\\9','\\q','\\x00','\\xZ1','\\x1','\\u1234','\\u123','\\u{}','\\u{g}','\\u{10ffff}','\\u{110000}','\\u{000000}','\\uD83D\\uDE00','\\', '\n','\r','a'+q+'tail']){
  add(q+body+q);add(q+body);add(q+body+q+' trailing');
 }
}
let seed=0x51a17e;
const random=n=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed%n;};
const parts=['a','0',' ','é','😀','\n','\r',' ',' ','\\n','\\0','\\01','\\x41','\\xZ','\\u{0}','\\u{10ffff}','\\u{110000}','\\uD800','\\q','\\\n','\\','"',"'"];
for(let n=0;n<4096;n++){const q=n%2?'"':"'";let body='';for(let i=0,count=random(10);i<count;i++)body+=parts[random(parts.length)];add(q+body+(n%5?q:''));}
for(const b of['','plain',' "x"','`x`'])add(b);
for(const bad of[[192,128],[224,128,128],[237,160,128],[244,144,128,128],[240,159,152]])add([34,...bad,34]);
const bytes=[],records=[];let accepted=0;
for(const input of inputs.values()){
 const expected=prefix(input);accepted+=Number(expected>0);bytes.push(33,33);const begin=bytes.length;
 bytes.push(...input);records.push(begin,input.length,expected);bytes.push(34,39,97,122);
}
mkdirSync(join(project,'target/generic-parser-migration'),{recursive:true});
const directory=mkdtempSync(join(project,'target/string-prefix-')),fixturePath=join(directory,'cases.bin'),file=join(directory,'differential.coil');
const aligned=Math.ceil(bytes.length/4)*4,fixture=Buffer.alloc(8+aligned+records.length*4);
fixture.writeUInt32LE(bytes.length,0);fixture.writeUInt32LE(inputs.size,4);Buffer.from(bytes).copy(fixture,8);
records.forEach((v,i)=>fixture.writeUInt32LE(v,8+aligned+i*4));writeFileSync(fixturePath,fixture);
writeFileSync(file,`(module string-prefix-differential)
(import "coil.primitive" :as p)
(import "experiments.react-hir-frontend.lexical-grammar" :as grammar)
(import "experiments.parser-generator.runtime" :as runtime)
(extern fopen [(ptr i8) (ptr i8)] (-> (ptr i8)))
(extern fclose [(ptr i8)] (-> i32))
(extern fread [(ptr u8) i64 i64 (ptr i8)] (-> i64))
(extern malloc [i64] (-> (ptr u8)))
(extern free [(ptr u8)] (-> void))
(extern printf [(ptr i8) ...] (-> i32))
(deftest string-prefixes
 (let [file (fopen c"${fixturePath}" c"rb")
       header (p/cast (ptr u32) (p/alloc-stack (array u32 2)))]
  (assert (!= (p/cast i64 file) 0))
  (assert (= (fread (p/cast (ptr u8) header) 1 8 file) 8))
  (assert (= (cast i64 (load header)) ${bytes.length}))
  (assert (= (cast i64 (load (p/index header 1))) ${inputs.size}))
  (let [bytes (malloc ${aligned+records.length*4})
        records (p/cast (ptr u32) (p/index bytes ${aligned})) (mut index) 0]
   (assert (!= (p/cast i64 bytes) 0))
   (assert (= (fread bytes 1 ${aligned+records.length*4} file) ${aligned+records.length*4}))
   (assert (= (fclose file) (cast i32 0)))
   (loop (if (>= (load index) ${inputs.size}) (break)
    (let [record (p/index records (* (load index) 3))
          begin (cast i64 (load record)) size (cast i64 (load (p/index record 1)))
          length (cast i64 (load (p/index record 2)))
          result (grammar/quoted-span (slice::new [u8] bytes (+ begin size)) begin 128)]
     (if (or (!= (.ok result) (> length 0))
             (!= (.consumed result) (+ begin length)))
         (printf c"DIFF index=%lld begin=%lld size=%lld expected=%lld actual=%lld error=%lld\\n"
                 (load index) begin size length (- (.consumed result) begin) (.error result)) 0)
     (assert (= (.ok result) (> length 0)))
     (assert (= (.consumed result) (+ begin length)))
     (assert (= (.count result) 0))
     (assert (= (.error result) (if (> length 0) runtime/OK runtime/SYNTAX)))
     (assert (>= (.offset result) begin))
     (assert (<= (.offset result) (+ begin size)))
     (set! index (+ (load index) 1)))))
   (free bytes))))
`);
const result=spawnSync(compiler,['test',file,'--jobs','1','--meta-opt=0','-O0','--debug-checks','--sanitize=address'],{cwd:join(project,'src/experiments/react-hir-frontend'),encoding:'utf8',timeout:1200000,maxBuffer:2*1024*1024});
assert.ifError(result.error);assert.equal(result.status,0,`string-prefix differential failed; retained ${file}\n${result.stdout}\n${result.stderr}`);
writeFileSync(join(project,'target/generic-parser-migration/string-prefix-results.json'),JSON.stringify({inputs:inputs.size,accepted,seed:'0x51a17e',nodeVersion:process.version,asan:true,absoluteOffsets:true,boundedSlices:true,oracle:'independent quote-boundary scan, fatal UTF-8 decoding and Node strict syntax compilation',failureOffsetsCompared:false,failureOffsetsBounded:true,grammarHash:createHash('sha256').update(readFileSync(join(project,'src/experiments/react-hir-frontend/string_rules.coil'))).digest('hex')},null,2)+'\n');
console.log(`${inputs.size} string-prefix comparisons pass with ASan (${accepted} accepted), absolute offsets and bounded slices`);
rmSync(directory,{recursive:true,force:true});
