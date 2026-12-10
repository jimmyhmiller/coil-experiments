// Development-only independent syntax/tree oracle for primary expression statements.
import assert from 'node:assert/strict';
import {parse} from '../../benchmarks/typescript-ast-oracle/node_modules/@typescript-eslint/typescript-estree/dist/index.js';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {isDeepStrictEqual} from 'node:util';
import {createHash} from 'node:crypto';
import {classifyFrontendOutput} from './frontend-output-status.mjs';
const [astArg,hirArg,output]=process.argv.slice(2);
assert.ok(astArg&&hirArg&&output,'usage: arrow-integration.mjs AST HIR REPORT.json');
const cases=[];
const add=(name,source,dialect='ts')=>cases.push({name,source,dialect});
for(const parameters of ['x','(x)','()','(x,)','(x=1)','(...rest)','(x,...rest)','({x})','([x])'])
 for(const prefix of ['', 'async ', 'async/*gap*/'])
  for(const body of ['x','{return x;}','({x})']) add(prefix+parameters+body,'const result = '+prefix+parameters+' => '+body+';','js');
for(const head of ['(x:T):T','<T>(x:T):T','<T,>(x:T):T','<T extends object>(x:T):T','(x):()=>T'])
 for(const prefix of ['', 'async ']) add('typed-'+prefix+head,'const result = '+prefix+head+' => x;');
for(const expression of ['async=>async','async async=>async','π=>π','\\u0061=>a','(x)=>y=>x+y',
 'flag ? (x) : ()=>x','flag ? call(x) : ()=>x','async\nx=>x','async\n(x)=>x'])
 add(expression,'const result = '+expression+';','js');
for(const expression of ['x = > x','x\n=>x','(x)\n=>x','(...rest,)=>x','(...rest=[])=>x','(...rest,x)=>x',
 '(x,x)=>x','({x},x)=>x','eval=>eval','arguments=>arguments','await=>await','yield=>yield',
 '(x=1,x)=>x','x?=>x','[x]=>x','{x}=>x'])add('invalid-'+expression,'const result = '+expression+';','js');
for(const expression of ['<T,>(x:T)=>x','async <T,>(x:T)=>x','(x:T)=><Panel value={x}/>'])
 add('tsx-'+expression,'const result = '+expression+';','tsx');
// Conditional colons and arrow return annotations share a prefix. These cases
// keep the distinction observable through complete independent reference trees.
for(const expression of [
 'flag ? (x) : ()=>x',
 'flag ? (x) : y=>x',
 'flag ? (x) : async y=>x',
 'flag ? (x): T => x : other',
 'flag ? (x): ()=>T => ()=>x : other',
 'flag ? (x) : (y): T => y',
 'flag ? ((x): T => x) : other',
 'flag ? (x): T => f<A,B>(x) : other',
 'flag ? (x): T => x < y ? a : b : other',
 'flag ? (x): T => x ?? other : fallback',
 'flag ? (x): T => x?.value : fallback',
 'flag ? (x): T => ({value: x}) : fallback',
 'flag ? (x) : ()=>"a:b"',
 'flag ? (x) : ()=> /a:b/',
 'flag ? (x) : ()=> `a:b`',
]) add('conditional-'+expression,'const result = '+expression+';');
for(const expression of [
 'flag ? (x) : ()=> <Panel>hello:there</Panel>',
 'flag ? (x): T => <Panel value={x}/> : other',
 'flag ? (x): T => <Panel>{x ? a : b}</Panel> : other',
]) add('conditional-tsx-'+expression,'const result = '+expression+';','tsx');
for(const expression of ['(x,\\u0078)=>x','({x:y},x)=>x',
 '(x=()=>{let x;return x;},y)=>x','(x=function(){let x;return x;},y)=>x',
 '({[(()=>{let x;return "key";})()]:x},y)=>x',
 '(x=class {static {let x;}},y)=>x']) add('parameter-scope-'+expression,'const result = '+expression+';','js');
const report={state:'running',referenceLabel:'TypeScript AST; host ECMAScript module syntax for JS cases',referenceCorrections:[],cases:[],differences:[],runtimeFailures:[],oracleFailures:[]},dir=mkdtempSync(join(tmpdir(),'coil-arrow-'));
report.binaries=Object.fromEntries([['ast',astArg],['hir',hirArg]].map(([name,path])=>[name,{path:resolve(path),sha256:createHash('sha256').update(readFileSync(resolve(path))).digest('hex')}]));
report.oraclePackageLockHash=createHash('sha256').update(readFileSync('benchmarks/typescript-ast-oracle/package-lock.json')).digest('hex');
report.nodeVersion=process.version;
const save=()=>writeFileSync(output,JSON.stringify(report,null,2)+'\n');
save();
function canonical(value){if(typeof value==='bigint'||(typeof value==='number'&&!Number.isFinite(value))||value instanceof RegExp)return null;if(Array.isArray(value))return value.map(canonical);if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().filter(k=>value[k]!==undefined).map(k=>[k,canonical(value[k])]));return value;}
const jsCases=cases.filter(item=>item.dialect==='js');
const host=spawnSync(process.execPath,['--experimental-vm-modules','--input-type=module','-e',
 "import vm from 'node:vm';import fs from 'node:fs';process.stdout.write(JSON.stringify(JSON.parse(fs.readFileSync(0,'utf8')).map(source=>{try{new vm.SourceTextModule(source);return {accepted:true,error:null};}catch(e){if(!(e instanceof SyntaxError))throw e;return {accepted:false,error:e.message};}})));"],
 {input:JSON.stringify(jsCases.map(item=>item.source)),encoding:'utf8',timeout:15000});
if(host.status!==0||host.signal!==null||host.error){
 report.state='failed';report.oracleFailures.push({status:host.status,signal:host.signal,error:host.error?String(host.error):null,stdout:host.stdout,stderr:host.stderr});save();
 rmSync(dir,{recursive:true,force:true});
}
assert.equal(host.status,0,host.stderr);assert.equal(host.signal,null);assert.ifError(host.error);
const hostResults=new Map(jsCases.map((item,index)=>[item.source,JSON.parse(host.stdout)[index]]));
try{
 for(const item of cases){
  const file=join(dir,'source.'+item.dialect);writeFileSync(file,item.source);
  let reference=null,referenceError=null;
  try{reference=canonical(parse(item.source,{sourceType:'module',range:false,jsx:item.dialect==='tsx'}));}catch(e){referenceError=e.message;}
  const rawReferenceAccepts=reference!==null;
  if(item.dialect==='js'){
   const syntax=hostResults.get(item.source);
   if(syntax.accepted!==rawReferenceAccepts)report.referenceCorrections.push({name:item.name,source:item.source,rawReferenceAccepts,hostAccepts:syntax.accepted,hostError:syntax.error});
   if(!syntax.accepted){reference=null;referenceError=syntax.error;}
   else assert.ok(reference,'host accepts but TypeScript cannot supply an AST: '+item.name);
  }
  const outputs={};
  for(const [name,bin,args]of [['ast',astArg,['--json']],['hir',hirArg,[]]]){
   const r=spawnSync(resolve(bin),[file,...args],{encoding:'utf8',timeout:15000,maxBuffer:16*1024*1024});
   const result={status:r.status,signal:r.signal,error:r.error?String(r.error):null,stdout:r.stdout,stderr:r.stderr};outputs[name]=result;
   if(classifyFrontendOutput(result)==='execution-failure'){report.runtimeFailures.push({name:item.name,backend:name,result});continue;}
   if((r.status===0)!==(reference!==null))report.differences.push({name:item.name,backend:name,kind:'acceptance',referenceError,result});
   else if(name==='ast'&&reference!==null){const actual=canonical(JSON.parse(r.stdout));if(!isDeepStrictEqual(actual,reference))report.differences.push({name:item.name,backend:name,kind:'tree',actual,reference});}
  }
  report.cases.push({...item,rawReferenceAccepts,referenceAccepts:reference!==null,referenceError,outputs});
  save();
 }
 report.state='terminal';save();
 console.log(`${report.cases.length} independent arrow cases; ${report.differences.length} discrepancies; ${report.runtimeFailures.length} execution failures`);
 for(const d of report.differences)console.log(`${d.name}: ${d.backend} ${d.kind}`);
 if(report.differences.length||report.runtimeFailures.length)process.exitCode=1;
}catch(error){report.state='failed';report.fatalError=String(error);save();throw error;}
finally{rmSync(dir,{recursive:true,force:true});}
