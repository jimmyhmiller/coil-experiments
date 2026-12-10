import {classifyFrontendOutput} from './frontend-output-status.mjs';
// Tiny inline programs have a uniform 3-second deadline. Timeouts, signals and
// unexpected exits are retained separately from syntax rejection; no case is skipped.
// Independent syntax and complete-tree probes for type-expression and infer constraints.
// Typed cases are labeled explicitly; Node is only a JavaScript cross-check.
// ESTree supplies syntax/complete-tree checks. Node module syntax checking is
// a secondary oracle; it compiles the original program without executing it.
// Preserve every disagreement; no frontend cases are skipped.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, appendFileSync, mkdtempSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
const [astArg, hirArg, reportArg, oldAst, oldHir] = process.argv.slice(2);
assert.ok(astArg && hirArg && reportArg, 'usage: type-callable-integration.mjs AST HIR REPORT [OLD_AST OLD_HIR]');
const require = createRequire(new URL('../../benchmarks/typescript-ast-oracle/package.json', import.meta.url));
const { parse } = require('@typescript-eslint/typescript-estree');
assert.equal(require('typescript').version, '6.0.3');
assert.equal(require('@typescript-eslint/typescript-estree/package.json').version, '8.71.2');
const checkers = { ast: resolve(astArg), hir: resolve(hirArg) };
const baseline = oldAst && oldHir ? { ast: resolve(oldAst), hir: resolve(oldHir) } : {};
const hash = file => createHash('sha256').update(readFileSync(file)).digest('hex');
const cases=[],add=(name,source,dialect='ts')=>cases.push({name,source,dialect});
add("callable-0-0","type Result=()=>U;");
add("callable-0-1","type Result=<T>()=>T;");
add("callable-0-2","type Result=new ()=>U;");
add("callable-0-3","type Result=abstract new <T>()=>U;");
add("callable-0-4","type Result={():U};");
add("callable-0-5","type Result={method():U};");
add("callable-0-6","type Result={get value():U};");
add("callable-0-7","type Result={set value()};");
add("callable-1-0","type Result=(x:T)=>U;");
add("callable-1-1","type Result=<T>(x:T)=>T;");
add("callable-1-2","type Result=new (x:T)=>U;");
add("callable-1-3","type Result=abstract new <T>(x:T)=>U;");
add("callable-1-4","type Result={(x:T):U};");
add("callable-1-5","type Result={method(x:T):U};");
add("callable-1-6","type Result={get value(x:T):U};");
add("callable-1-7","type Result={set value(x:T)};");
add("callable-2-0","type Result=(x?:T)=>U;");
add("callable-2-1","type Result=<T>(x?:T)=>T;");
add("callable-2-2","type Result=new (x?:T)=>U;");
add("callable-2-3","type Result=abstract new <T>(x?:T)=>U;");
add("callable-2-4","type Result={(x?:T):U};");
add("callable-2-5","type Result={method(x?:T):U};");
add("callable-2-6","type Result={get value(x?:T):U};");
add("callable-2-7","type Result={set value(x?:T)};");
add("callable-3-0","type Result=(...x:T[])=>U;");
add("callable-3-1","type Result=<T>(...x:T[])=>T;");
add("callable-3-2","type Result=new (...x:T[])=>U;");
add("callable-3-3","type Result=abstract new <T>(...x:T[])=>U;");
add("callable-3-4","type Result={(...x:T[]):U};");
add("callable-3-5","type Result={method(...x:T[]):U};");
add("callable-3-6","type Result={get value(...x:T[]):U};");
add("callable-3-7","type Result={set value(...x:T[])};");
add("callable-4-0","type Result=(this:T,x:U)=>U;");
add("callable-4-1","type Result=<T>(this:T,x:U)=>T;");
add("callable-4-2","type Result=new (this:T,x:U)=>U;");
add("callable-4-3","type Result=abstract new <T>(this:T,x:U)=>U;");
add("callable-4-4","type Result={(this:T,x:U):U};");
add("callable-4-5","type Result={method(this:T,x:U):U};");
add("callable-4-6","type Result={get value(this:T,x:U):U};");
add("callable-4-7","type Result={set value(this:T,x:U)};");
add("callable-5-0","type Result=({x}:T)=>U;");
add("callable-5-1","type Result=<T>({x}:T)=>T;");
add("callable-5-2","type Result=new ({x}:T)=>U;");
add("callable-5-3","type Result=abstract new <T>({x}:T)=>U;");
add("callable-5-4","type Result={({x}:T):U};");
add("callable-5-5","type Result={method({x}:T):U};");
add("callable-5-6","type Result={get value({x}:T):U};");
add("callable-5-7","type Result={set value({x}:T)};");
add("callable-6-0","type Result=([x]:T)=>U;");
add("callable-6-1","type Result=<T>([x]:T)=>T;");
add("callable-6-2","type Result=new ([x]:T)=>U;");
add("callable-6-3","type Result=abstract new <T>([x]:T)=>U;");
add("callable-6-4","type Result={([x]:T):U};");
add("callable-6-5","type Result={method([x]:T):U};");
add("callable-6-6","type Result={get value([x]:T):U};");
add("callable-6-7","type Result={set value([x]:T)};");
add("callable-7-0","type Result=(x:T,...y:U[])=>U;");
add("callable-7-1","type Result=<T>(x:T,...y:U[])=>T;");
add("callable-7-2","type Result=new (x:T,...y:U[])=>U;");
add("callable-7-3","type Result=abstract new <T>(x:T,...y:U[])=>U;");
add("callable-7-4","type Result={(x:T,...y:U[]):U};");
add("callable-7-5","type Result={method(x:T,...y:U[]):U};");
add("callable-7-6","type Result={get value(x:T,...y:U[]):U};");
add("callable-7-7","type Result={set value(x:T,...y:U[])};");
add("callable-8-0","type Result=(for:T)=>U;");
add("callable-8-1","type Result=<T>(for:T)=>T;");
add("callable-8-2","type Result=new (for:T)=>U;");
add("callable-8-3","type Result=abstract new <T>(for:T)=>U;");
add("callable-8-4","type Result={(for:T):U};");
add("callable-8-5","type Result={method(for:T):U};");
add("callable-8-6","type Result={get value(for:T):U};");
add("callable-8-7","type Result={set value(for:T)};");
add("callable-9-0","type Result=(\\u0069n:T)=>U;");
add("callable-9-1","type Result=<T>(\\u0069n:T)=>T;");
add("callable-9-2","type Result=new (\\u0069n:T)=>U;");
add("callable-9-3","type Result=abstract new <T>(\\u0069n:T)=>U;");
add("callable-9-4","type Result={(\\u0069n:T):U};");
add("callable-9-5","type Result={method(\\u0069n:T):U};");
add("callable-9-6","type Result={get value(\\u0069n:T):U};");
add("callable-9-7","type Result={set value(\\u0069n:T)};");
add("callable-10-0","type Result=(x:T,)=>U;");
add("callable-10-1","type Result=<T>(x:T,)=>T;");
add("callable-10-2","type Result=new (x:T,)=>U;");
add("callable-10-3","type Result=abstract new <T>(x:T,)=>U;");
add("callable-10-4","type Result={(x:T,):U};");
add("callable-10-5","type Result={method(x:T,):U};");
add("callable-10-6","type Result={get value(x:T,):U};");
add("callable-10-7","type Result={set value(x:T,)};");
add("callable-11-0","type Result=(...x:T[],)=>U;");
add("callable-11-1","type Result=<T>(...x:T[],)=>T;");
add("callable-11-2","type Result=new (...x:T[],)=>U;");
add("callable-11-3","type Result=abstract new <T>(...x:T[],)=>U;");
add("callable-11-4","type Result={(...x:T[],):U};");
add("callable-11-5","type Result={method(...x:T[],):U};");
add("callable-11-6","type Result={get value(...x:T[],):U};");
add("callable-11-7","type Result={set value(...x:T[],)};");
add("callable-12-0","type Result=(...x?:T[])=>U;");
add("callable-12-1","type Result=<T>(...x?:T[])=>T;");
add("callable-12-2","type Result=new (...x?:T[])=>U;");
add("callable-12-3","type Result=abstract new <T>(...x?:T[])=>U;");
add("callable-12-4","type Result={(...x?:T[]):U};");
add("callable-12-5","type Result={method(...x?:T[]):U};");
add("callable-12-6","type Result={get value(...x?:T[]):U};");
add("callable-12-7","type Result={set value(...x?:T[])};");
add("callable-13-0","type Result=(x:T=1)=>U;");
add("callable-13-1","type Result=<T>(x:T=1)=>T;");
add("callable-13-2","type Result=new (x:T=1)=>U;");
add("callable-13-3","type Result=abstract new <T>(x:T=1)=>U;");
add("callable-13-4","type Result={(x:T=1):U};");
add("callable-13-5","type Result={method(x:T=1):U};");
add("callable-13-6","type Result={get value(x:T=1):U};");
add("callable-13-7","type Result={set value(x:T=1)};");
add("callable-name-0","type Result=(await:T)=>U;");
add("callable-name-1","type Result=(yield:T)=>U;");
add("callable-name-2","type Result=(this:T)=>U;");
add("callable-name-3","type Result=(readonly:T)=>U;");
add("callable-name-4","type Result=(interface:T)=>U;");
add("callable-name-5","type Result=(for:T)=>U;");
add("callable-name-6","type Result=(in:T)=>U;");
add("callable-name-7","type Result=(default:T)=>U;");
add("callable-name-8","type Result=(instanceof:T)=>U;");
add("callable-name-9","type Result=(class:T)=>U;");
add("callable-name-10","type Result=(break:T)=>U;");
add("callable-name-11","type Result=(null:T)=>U;");
add("callable-name-12","type Result=(true:T)=>U;");
add("callable-name-13","type Result=(false:T)=>U;");
add("callable-name-14","type Result=(import:T)=>U;");
add("callable-name-15","type Result=(new:T)=>U;");
add("callable-name-16","type Result=(\\u0074his:T)=>U;");
add("callable-name-17","type Result=(\\u0066or:T)=>U;");
add("callable-boundary-0","type Result={():U};");
add("callable-boundary-1","type Result={()};");
add("callable-boundary-2","type Result={method()};");
add("callable-boundary-3","type Result={method()\nnext:T};");
add("callable-boundary-4","type Result={method()/*\n*/next:T};");
add("callable-boundary-5","type Result=()=>T;");
add("callable-boundary-6","type Result=()= /* gap */ >T;");
add("callable-boundary-7","type Result=(... /* gap */ x:T[])=>U;");
add("callable-boundary-8","type Result=(. . .x:T[])=>U;");
add("callable-boundary-9","type Result={get value<T>():T};");
add("callable-boundary-10","type Result={set value(x:T):U};");
add("callable-boundary-11","type Result={method<T>(x:T):T};");
add("callable-boundary-12","type Result=({x},[y])=>T;");
add("callable-boundary-13","type Result=(this:T)=>this;");
add("callable-boundary-14","type Result=(x?:T,y:U)=>V;");
assert.equal(new Set(cases.map(x=>x.name)).size,cases.length,"probe names must be unique");
function normalize(value) {
 if (typeof value === 'bigint' || typeof value === 'number' && !Number.isFinite(value) || value instanceof RegExp) return null;
 if (Array.isArray(value)) return value.map(normalize);
 if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().filter(k => value[k] !== undefined).map(k => [k, normalize(value[k])]));
 return value;
}
const report = { fullMigrationComplete: false, nodeVersion: process.version, checkerHashes: Object.fromEntries(Object.entries(checkers).map(([k,p])=>[k,hash(p)])), baselineHashes: Object.fromEntries(Object.entries(baseline).map(([k,p])=>[k,hash(p)])), cases: [], differences: [], baselineDifferences: [], baselineAstComparisons: [], exactAstComparisons: 0, syntaxOracle: "TypeScript-ESTree 8.71.2 / TypeScript 6.0.3", nodeOracle: "node --check --input-type=module", nodeDisagreements: [], referenceRejections: [], runtimeFailures: [], baselineRuntimeFailures: [], probeTimeoutMs: 3000 };
const directory = mkdtempSync(join(tmpdir(), 'coil-type-expression-'));
let active = null;
const journal = reportArg+'.events.jsonl';
writeFileSync(journal,JSON.stringify({type:'run-start',checkerHashes:report.checkerHashes,baselineHashes:report.baselineHashes,probeTimeoutMs:report.probeTimeoutMs})+'\n');
const ordinary = output => classifyFrontendOutput(output)!=='execution-failure';
const run = (binary,file,args=[]) => {
 const r=spawnSync(binary,[file,...args],{encoding:'utf8',timeout:report.probeTimeoutMs,maxBuffer:16*1024*1024});
 const output={status:r.status,stdout:r.stdout||'',stderr:r.stderr||'',signal:r.signal,error:r.error?{code:r.error.code,message:r.error.message}:null};
 if(!ordinary(output)){
  const previous=Object.values(baseline).includes(binary);
  const backend=Object.entries(previous?baseline:checkers).find(([,path])=>path===binary)?.[0];
  (previous?report.baselineRuntimeFailures:report.runtimeFailures).push({...active,backend,args,...output});
 }
 appendFileSync(journal,JSON.stringify({type:'backend-output',...active,binary,args,...output})+'\n');
 return output;
};

try {
 for (const {name,source,dialect} of cases) {
  active={name,source,dialect};
  appendFileSync(journal,JSON.stringify({type:'case-start',...active})+'\n');
  let reference, referenceError=null;
  let nodeAccepts=null;
  if(dialect==='js'){const nodeCheck=spawnSync(process.execPath,['--check','--input-type=module'],{input:source,encoding:'utf8',timeout:15000,maxBuffer:1024*1024});assert.ifError(nodeCheck.error);assert.equal(nodeCheck.signal,null);assert.ok(nodeCheck.status===0||nodeCheck.status===1);if(nodeCheck.status===1)assert.match(nodeCheck.stderr,/SyntaxError:/);nodeAccepts=nodeCheck.status===0;}
  try {reference=normalize(parse(source,{sourceType:'module',range:false}));} catch(error) {referenceError=error.message;}
  const expected=referenceError===null;
  if(dialect==='js'&&nodeAccepts!==expected)report.nodeDisagreements.push({name,source,nodeAccepts,referenceAccepts:expected,referenceError});
  const file=join(directory,dialect==='ts'?'source.ts':'source.js');writeFileSync(file,source);
  const entry={name,source,dialect,nodeAccepts,referenceAccepts:expected,referenceError,outputs:{},baseline:{}};
  for(const [backend,binary]of Object.entries(checkers)){const output=run(binary,file);entry.outputs[backend]=output;if(ordinary(output)&&(output.status===0)!==expected)report.differences.push({name,backend,expected,actual:output.status===0});}
  for(const [backend,binary]of Object.entries(baseline)){const output=run(binary,file);entry.baseline[backend]=output;if(ordinary(output)&&(output.status===0)!==expected)report.baselineDifferences.push({name,backend,expected,actual:output.status===0});}
  if(expected&&entry.outputs.ast.status===0){
   const output=run(checkers.ast,file,['--json']);
   if(output.status!==0){report.differences.push({name,backend:'ast-json',output});report.cases.push(entry);continue;}
   let actual;try{actual=normalize(JSON.parse(output.stdout));}catch(error){report.runtimeFailures.push({...active,backend:'ast-json',error:String(error),output});report.cases.push(entry);continue;}
   report.exactAstComparisons++;
   if(!isDeepStrictEqual(actual,reference)){
    report.differences.push({name,backend:'exact-ast',actual,expected:reference});
    if(baseline.ast){const before=run(baseline.ast,file,['--json']);report.baselineAstComparisons.push({name,statusMatches:before.status===output.status,completeOutputMatches:before.stdout===output.stdout&&before.stderr===output.stderr});}
   }
  }
  report.cases.push(entry);
 }
 writeFileSync(reportArg,JSON.stringify(report,null,2)+'\n');
 assert.equal(report.runtimeFailures.length,0,JSON.stringify(report.runtimeFailures));
 assert.equal(report.differences.length,0,JSON.stringify(report.differences));
 console.log(`${cases.length} type-callable probes pass for AST/HIR, ${report.exactAstComparisons} exact AST comparisons, ${report.nodeDisagreements.length} Node/reference disagreements retained`);
}finally{rmSync(directory,{recursive:true,force:true});}
