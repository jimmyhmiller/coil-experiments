// Development-only execution differential for Coil's LLVM text normalization.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
const [compilerArg,reportArg]=process.argv.slice(2);assert.ok(compilerArg&&reportArg);
const compiler=resolve(compilerArg),output=resolve(reportArg),dir=output+'.artifacts';
assert.ok(!existsSync(output)&&!existsSync(dir),'use fresh diagnostic paths');mkdirSync(dir,{recursive:true});
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const payloads=['','@g.9','@str.42','@cstr.123','@__coil_llvm_ir_81','#0 #9 #123',
 '"@g.9" \\ @str.42\n#9', '@g.9suffix @g.9_suffix @str.42tail',
 'λ😀 @g.9', '\0@g.9\0', '@g.9 @str.9 @cstr.9 @__coil_llvm_ir_9 #9',
 Buffer.from([0,34,64,103,46,57,34,92,10,13,255,0])];
const report={compiler,compilerHash:hash(readFileSync(compiler)),harnessHash:hash(readFileSync(new URL(import.meta.url))),nodeVersion:process.version,cases:[],failures:[]};
const run=(exe,args)=>{const r=spawnSync(exe,args,{encoding:null,timeout:30000,maxBuffer:4*1024*1024});return {status:r.status,signal:r.signal,error:r.error?String(r.error):null,stdout:r.stdout||Buffer.alloc(0),stderr:r.stderr||Buffer.alloc(0)};};
const successful=r=>r.status===0&&!r.signal&&!r.error;
function literal(bytes){return [...bytes].map(b=>b>=32&&b<127&&b!==34&&b!==92?String.fromCharCode(b):'\\'+b.toString(16).toUpperCase().padStart(2,'0')).join('');}
for(const seed of [9,42,123,10001])for(const payload of payloads){
 const data=Buffer.isBuffer(payload)?payload:Buffer.from(payload),index=report.cases.length;
 const raw=join(dir,index+'.input.ll'),canonical=join(dir,index+'.canonical.ll'),normalized=join(dir,index+'.normalized.ll');
 const functions=Array.from({length:16},(_,i)=>`define i32 @helper${i}() #${i} { ret i32 ${i} }`).join('\n');
 const attributes=Array.from({length:16},(_,i)=>`attributes #${i} = { "coilexptest"="v${(i*7)%17}" }`).join('\n');
 const ir=`@payload = private constant [${data.length} x i8] c"${literal(data)}"
@g.${seed} = global i32 1
@str.${seed} = global i32 2
@cstr.${seed} = global i32 3
@"quoted@g.${seed}" = global i32 11
@g.${seed}suffix = global i32 5
declare i64 @write(i32, ptr, i64)
define i32 @__coil_llvm_ir_${seed}() { ret i32 7 }
${functions}
define i32 @main() #0 {
entry:
 %written = call i64 @write(i32 1, ptr @payload, i64 ${data.length})
 %a = load i32, ptr @g.${seed}
 %b = load i32, ptr @str.${seed}
 %c = load i32, ptr @cstr.${seed}
 %d = load i32, ptr @"quoted@g.${seed}"
 %e = load i32, ptr @g.${seed}suffix
 %f = call i32 @__coil_llvm_ir_${seed}()
 %ab = add i32 %a, %b
 %cd = add i32 %c, %d
 %ef = add i32 %e, %f
 %abcd = add i32 %ab, %cd
 %total = add i32 %abcd, %ef
 %values = icmp eq i32 %total, 29
 %bytes = icmp eq i64 %written, ${data.length}
 %ok = and i1 %values, %bytes
 %status = select i1 %ok, i32 0, i32 9
 ret i32 %status
}
${attributes}
`;
 writeFileSync(raw,ir);
 const item={index,seed,expectedHex:data.toString('hex'),stages:{}};
 const retain=(name,r)=>{item.stages[name]={status:r.status,signal:r.signal,error:r.error,stdoutHex:r.stdout.toString('hex'),stderr:r.stderr.toString('utf8')};return r;};
 const printed=retain('llvmPrinter',run('opt',['-S','-passes=verify',raw,'-o',canonical]));
 if(successful(printed)){
  const reference=retain('referenceExecution',run('lli',[canonical]));
  const text=retain('normalization',run(compiler,['__normalize',canonical]));
  if(successful(text)){
   writeFileSync(normalized,text.stdout);
   const verified=retain('verification',run('opt',['-passes=verify','-disable-output',normalized]));
   if(successful(verified)){
    const candidate=retain('candidateExecution',run('lli',[normalized]));
    item.passed=successful(reference)&&reference.stdout.equals(data)&&successful(candidate)&&candidate.stdout.equals(data)
      &&text.stdout.includes(Buffer.from(`@"quoted@g.${seed}"`))&&text.stdout.includes(Buffer.from(`@g.${seed}suffix`));
   }
  }
 }
 if(!item.passed)report.failures.push(index);report.cases.push(item);
}
writeFileSync(output,JSON.stringify(report,null,2)+'\n');
console.log(`${report.cases.length} LLVM normalization execution cases; ${report.failures.length} failures`);
if(report.failures.length)process.exitCode=1;
