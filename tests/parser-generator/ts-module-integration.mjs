// Development-only independent syntax/tree oracle for TypeScript module statements.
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
assert.ok(astArg&&hirArg&&output,'usage: ts-module-integration.mjs AST HIR REPORT.json');
const cases=[];
const add=(name,source)=>cases.push({name,source,dialect:'ts'});
for(const alias of ['Alias','type','yield','eval','arguments','namespace','readonly','class',String.raw`\u0063lass`,String.raw`\u0041lias`,'π'])
 for(const reference of ['require("library")','Library.Core.Value','require.member','Library.default','Library.π'])
  add(`alias-${alias}-${reference}`,`import ${alias} = ${reference};`);
for(const gap of [' ',' /*comment*/ ','\n']){
 add(`typed-${JSON.stringify(gap)}`,`import type${gap}Alias = require("library");`);
 add(`typed-qualified-${JSON.stringify(gap)}`,`import type${gap}Alias = Library.Core;`);
 add(`alias-type-${JSON.stringify(gap)}`,`import type${gap}= require("library");`);
}
for(const source of ['import Alias = Library.Core\nconst value = 1;',
 'import Alias = require("library")\nconst value = 1;',
 'export = value;', 'export = fn(value);', 'export as namespace PublicLibrary;',
 'export as namespace π;', 'export as namespace class;',
 'import Alias = ;','import Alias = Library.;','import Alias = require();',
 'import Alias = require(value);','import type = ;','import type Alias = ;',
 'export as Name;', 'export namespace Name;', 'export = ;',
 'import Alias = require("library", "other");'])add(source,source);
const report={cases:[],differences:[],runtimeFailures:[]},dir=mkdtempSync(join(tmpdir(),'coil-ts-modules-'));
report.binaries=Object.fromEntries([['ast',astArg],['hir',hirArg]].map(([name,path])=>[name,{path:resolve(path),sha256:createHash('sha256').update(readFileSync(resolve(path))).digest('hex')}]));
report.oraclePackageLockHash=createHash('sha256').update(readFileSync('benchmarks/typescript-ast-oracle/package-lock.json')).digest('hex');
report.nodeVersion=process.version;
function canonical(value){if(Array.isArray(value))return value.map(canonical);if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().filter(k=>value[k]!==undefined).map(k=>[k,canonical(value[k])]));return value;}
try{
 for(const item of cases){
  const file=join(dir,'source.ts');writeFileSync(file,item.source);
  let reference=null,referenceError=null;
  try{reference=canonical(parse(item.source,{sourceType:'module',range:false}));}catch(e){referenceError=e.message;}
  const outputs={};
  for(const [name,bin,args]of [['ast',astArg,['--json']],['hir',hirArg,[]]]){
   const r=spawnSync(resolve(bin),[file,...args],{encoding:'utf8',timeout:15000,maxBuffer:16*1024*1024});
   const result={status:r.status,signal:r.signal,error:r.error?String(r.error):null,stdout:r.stdout,stderr:r.stderr};outputs[name]=result;
   if(classifyFrontendOutput(result)==='execution-failure'){report.runtimeFailures.push({name:item.name,backend:name,result});continue;}
   if((r.status===0)!==(reference!==null))report.differences.push({name:item.name,backend:name,kind:'acceptance',referenceError,result});
   else if(name==='ast'&&reference!==null){const actual=canonical(JSON.parse(r.stdout));if(!isDeepStrictEqual(actual,reference))report.differences.push({name:item.name,backend:name,kind:'tree',actual,reference});}
  }
  report.cases.push({...item,referenceAccepts:reference!==null,referenceError,outputs});
 }
 writeFileSync(output,JSON.stringify(report,null,2)+'\n');
 console.log(`${report.cases.length} independent TypeScript module cases; ${report.differences.length} discrepancies; ${report.runtimeFailures.length} execution failures`);
 for(const d of report.differences)console.log(`${d.name}: ${d.backend} ${d.kind}`);
 if(report.differences.length||report.runtimeFailures.length)process.exitCode=1;
}finally{rmSync(dir,{recursive:true,force:true});}
