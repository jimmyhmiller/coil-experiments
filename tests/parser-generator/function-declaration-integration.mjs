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
assert.ok(astArg&&hirArg&&output,'usage: primary-integration.mjs AST HIR REPORT.json');
const cases=[];
const add=(name,source,dialect='ts')=>cases.push({name,source,dialect});
for(const prefix of ['function','function*','async function','async function*'])
 for(const params of ['', 'x', 'x:number', 'x=1', '...rest', 'x,...rest', 'x,', '{x}', '[x]'])
  add(prefix+'('+params+')', prefix+' named('+params+'){return 1;}');
for(const prefix of ['function','async function'])
 for(const header of ['f(x:number):number', 'f<T>(x:T):T', 'f(...rest:number[]):void'])
  for(const ending of [';', '\nconst next=1;']) add('signature-'+prefix+header+ending,prefix+' '+header+ending);
for(const name of ['await','yield','eval','arguments','implements','interface','let','package','private','protected','public','static','\\u0063lass','\\u0061wait'])
 add('name-'+name,'function '+name+'() {}','js');
for(const prefix of ['function','function*','async function','async function*'])
 for(const params of ['...rest,','...rest=[]','...rest,x']) add('rest-'+prefix+params,prefix+' named('+params+') {}','js');
for(const source of ['function () {}','async\nfunction named(){}','function f(x=sideEffect()){return x;} outer();',
 'export function f(){}','export default function named(){}','declare function f(x:number):number;'])add(source,source);
for(const prefix of ['function','function*','async function','async function*'])
 for(const name of ['', ' named']) add('default-'+prefix+name,'export default '+prefix+name+'() {}','js');
for(const prefix of ['function','function*','async function','async function*'])
 for(const modifiers of ['', 'export ', 'default ']) add('required-name-'+modifiers+prefix,modifiers+prefix+'() {}','js');
add('default-context-does-not-leak','export default function(){ function() {} }','js');
for(const parameters of ['x,x','{x},x','x=1,x','x,\\u0078'])
 add('duplicate-parameters-'+parameters,'function named('+parameters+'){}','js');
for(const parameters of ['{x:y},x','x=()=>{let x;return x;},y','x=class {static {let x;}},y'])
 add('isolated-parameters-'+parameters,'function named('+parameters+'){}','js');
const report={referenceLabel:'TypeScript AST; host ECMAScript module syntax for JS cases',referenceCorrections:[],cases:[],differences:[],runtimeFailures:[]},dir=mkdtempSync(join(tmpdir(),'coil-declaration-'));
report.binaries=Object.fromEntries([['ast',astArg],['hir',hirArg]].map(([name,path])=>[name,{path:resolve(path),sha256:createHash('sha256').update(readFileSync(resolve(path))).digest('hex')}]));
report.oraclePackageLockHash=createHash('sha256').update(readFileSync('benchmarks/typescript-ast-oracle/package-lock.json')).digest('hex');
report.nodeVersion=process.version;
function canonical(value){if(typeof value==='bigint'||(typeof value==='number'&&!Number.isFinite(value))||value instanceof RegExp)return null;if(Array.isArray(value))return value.map(canonical);if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().filter(k=>value[k]!==undefined).map(k=>[k,canonical(value[k])]));return value;}
const jsCases=cases.filter(item=>item.dialect==='js');
const host=spawnSync(process.execPath,['--experimental-vm-modules','--input-type=module','-e',
 "import vm from 'node:vm';import fs from 'node:fs';process.stdout.write(JSON.stringify(JSON.parse(fs.readFileSync(0,'utf8')).map(source=>{try{new vm.SourceTextModule(source);return {accepted:true,error:null};}catch(e){if(!(e instanceof SyntaxError))throw e;return {accepted:false,error:e.message};}})));"],
 {input:JSON.stringify(jsCases.map(item=>item.source)),encoding:'utf8',timeout:15000});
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
 }
 writeFileSync(output,JSON.stringify(report,null,2)+'\n');
 console.log(`${report.cases.length} independent function declaration cases; ${report.differences.length} discrepancies; ${report.runtimeFailures.length} execution failures`);
 for(const d of report.differences)console.log(`${d.name}: ${d.backend} ${d.kind}`);
 if(report.differences.length||report.runtimeFailures.length)process.exitCode=1;
}finally{rmSync(dir,{recursive:true,force:true});}
