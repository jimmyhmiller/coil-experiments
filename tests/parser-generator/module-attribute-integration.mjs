// Development-only independent syntax/tree oracle for module attribute statements.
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
assert.ok(astArg&&hirArg&&output,'usage: module-attribute-integration.mjs AST HIR REPORT.json');
const cases=[];
const add=(name,source)=>cases.push({name,source,dialect:'ts'});
for(const keyword of ['with','assert']){
 for(const prefix of ['import resource from "library"','import "library"','export * from "library"','export {default as resource} from "library"']){
  for(const body of ['{}','{type:"json"}','{type:"json",}', '{default:"json", π:"text"}', '{"type":"json"}', '{"\\u0074ype":"json"}', '{\\u0074ype:"json"}', '{"":"json"}', '{type:"json", extra:"text"}',
    '{"":"json","":"text"}', '{"\\x74ype":"json",type:"text"}', '{π:"json","\\u03c0":"text"}',
    '{"𐐀":"json","\\ud801\\udc00":"text"}', '{"\\ud800":"json","\\u{d800}":"text"}',
    '{"\\0":"json","\\u0000":"text"}', '{"\\0":"json","":"text"}', '{"\\ud800":"json","\\ud801":"text"}',
    '{type:1}', '{type:true}', '{type:null}', '{type:{}}', '{type:`json`}', '{1:"json"}', '{type:"json" extra:"text"}', '{,}', '{type:"json",,}', '{type:"json",type:"text"}', '{type:"json","\\u0074ype":"text"}'])
   add(prefix+' '+keyword+' '+body,prefix+' '+keyword+' '+body+';');
 }
}
for(const source of ['import "one" with {type:"json"}; import "two" with {type:"json"};',
 'class C { #field; } import "x" with {constructor:"text"};',
 'import resource from "library" with;', 'import resource from "library" with {type};',
 'export * from "library" with {type:"json";}', 'import resource from "library" with {type:"json"} with {};'])add(source,source);
const report={referenceLabel:'TypeScript AST plus ECMAScript attribute-key early error',referenceCorrections:[],cases:[],differences:[],runtimeFailures:[]},dir=mkdtempSync(join(tmpdir(),'coil-module-attributes-'));
report.binaries=Object.fromEntries([['ast',astArg],['hir',hirArg]].map(([name,path])=>[name,{path:resolve(path),sha256:createHash('sha256').update(readFileSync(resolve(path))).digest('hex')}]));
report.oraclePackageLockHash=createHash('sha256').update(readFileSync('benchmarks/typescript-ast-oracle/package-lock.json')).digest('hex');
report.nodeVersion=process.version;
function canonical(value){if(Array.isArray(value))return value.map(canonical);if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().filter(k=>value[k]!==undefined).map(k=>[k,canonical(value[k])]));return value;}
try{
 for(const item of cases){
  const file=join(dir,'source.ts');writeFileSync(file,item.source);
  let reference=null,referenceError=null;
  try{reference=canonical(parse(item.source,{sourceType:'module',range:false}));}catch(e){referenceError=e.message;}
  const rawReferenceAccepts=reference!==null;
  // An independent structural early-error check on the pinned oracle's AST.
  // No source spelling or case name is exempted; equivalent decoded keys clash.
  if(reference!==null){
   const pending=[reference];let duplicate=null;
   while(pending.length&&duplicate===null){const node=pending.pop();if(!node||typeof node!=='object')continue;
    if(Array.isArray(node.attributes)&&node.attributes.every(a=>a.type==='ImportAttribute')){
     const keys=new Set();for(const attribute of node.attributes){const key=attribute.key.type==='Identifier'?attribute.key.name:attribute.key.value;
      if(keys.has(key)){duplicate=key;break;}keys.add(key);}
    }
    for(const child of Object.values(node))if(child&&typeof child==='object')pending.push(...(Array.isArray(child)?child:[child]));
   }
   if(duplicate!==null){reference=null;referenceError='Duplicate decoded import attribute key';report.referenceCorrections.push({name:item.name,key:duplicate,rawReferenceAccepts:true,specification:'https://tc39.es/ecma262/2025/multipage/ecmascript-language-scripts-and-modules.html#sec-imports-static-semantics-early-errors'});}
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
 console.log(`${report.cases.length} independent module attribute cases; ${report.differences.length} discrepancies; ${report.runtimeFailures.length} execution failures`);
 for(const d of report.differences)console.log(`${d.name}: ${d.backend} ${d.kind}`);
 if(report.differences.length||report.runtimeFailures.length)process.exitCode=1;
}finally{rmSync(dir,{recursive:true,force:true});}
