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
assert.ok(astArg && hirArg && reportArg, 'usage: type-index-integration.mjs AST HIR REPORT [OLD_AST OLD_HIR]');
const require = createRequire(new URL('../../benchmarks/typescript-ast-oracle/package.json', import.meta.url));
const { parse } = require('@typescript-eslint/typescript-estree');
assert.equal(require('typescript').version, '6.0.3');
assert.equal(require('@typescript-eslint/typescript-estree/package.json').version, '8.71.2');
const checkers = { ast: resolve(astArg), hir: resolve(hirArg) };
const baseline = oldAst && oldHir ? { ast: resolve(oldAst), hir: resolve(oldHir) } : {};
const hash = file => createHash('sha256').update(readFileSync(file)).digest('hex');
const cases=[],add=(name,source,dialect='ts')=>cases.push({name,source,dialect});
add("index-0-0-0","type Result={[key:string]:Box<T[]>};");
add("index-0-0-1","type Result={readonly [key:string]:Box<T[]>};");
add("index-0-1-0","type Result={[key:number]:Box<T[]>};");
add("index-0-1-1","type Result={readonly [key:number]:Box<T[]>};");
add("index-0-2-0","type Result={[key:symbol]:Box<T[]>};");
add("index-0-2-1","type Result={readonly [key:symbol]:Box<T[]>};");
add("index-0-3-0","type Result={[key:`data-${string}`]:Box<T[]>};");
add("index-0-3-1","type Result={readonly [key:`data-${string}`]:Box<T[]>};");
add("index-0-4-0","type Result={[key:string | number]:Box<T[]>};");
add("index-0-4-1","type Result={readonly [key:string | number]:Box<T[]>};");
add("index-0-5-0","type Result={[key:infer U]:Box<T[]>};");
add("index-0-5-1","type Result={readonly [key:infer U]:Box<T[]>};");
add("index-0-6-0","type Result={[key:T extends U ? A:B]:Box<T[]>};");
add("index-0-6-1","type Result={readonly [key:T extends U ? A:B]:Box<T[]>};");
add("index-1-0-0","type Result={[string:string]:Box<T[]>};");
add("index-1-0-1","type Result={readonly [string:string]:Box<T[]>};");
add("index-1-1-0","type Result={[string:number]:Box<T[]>};");
add("index-1-1-1","type Result={readonly [string:number]:Box<T[]>};");
add("index-1-2-0","type Result={[string:symbol]:Box<T[]>};");
add("index-1-2-1","type Result={readonly [string:symbol]:Box<T[]>};");
add("index-1-3-0","type Result={[string:`data-${string}`]:Box<T[]>};");
add("index-1-3-1","type Result={readonly [string:`data-${string}`]:Box<T[]>};");
add("index-1-4-0","type Result={[string:string | number]:Box<T[]>};");
add("index-1-4-1","type Result={readonly [string:string | number]:Box<T[]>};");
add("index-1-5-0","type Result={[string:infer U]:Box<T[]>};");
add("index-1-5-1","type Result={readonly [string:infer U]:Box<T[]>};");
add("index-1-6-0","type Result={[string:T extends U ? A:B]:Box<T[]>};");
add("index-1-6-1","type Result={readonly [string:T extends U ? A:B]:Box<T[]>};");
add("index-2-0-0","type Result={[number:string]:Box<T[]>};");
add("index-2-0-1","type Result={readonly [number:string]:Box<T[]>};");
add("index-2-1-0","type Result={[number:number]:Box<T[]>};");
add("index-2-1-1","type Result={readonly [number:number]:Box<T[]>};");
add("index-2-2-0","type Result={[number:symbol]:Box<T[]>};");
add("index-2-2-1","type Result={readonly [number:symbol]:Box<T[]>};");
add("index-2-3-0","type Result={[number:`data-${string}`]:Box<T[]>};");
add("index-2-3-1","type Result={readonly [number:`data-${string}`]:Box<T[]>};");
add("index-2-4-0","type Result={[number:string | number]:Box<T[]>};");
add("index-2-4-1","type Result={readonly [number:string | number]:Box<T[]>};");
add("index-2-5-0","type Result={[number:infer U]:Box<T[]>};");
add("index-2-5-1","type Result={readonly [number:infer U]:Box<T[]>};");
add("index-2-6-0","type Result={[number:T extends U ? A:B]:Box<T[]>};");
add("index-2-6-1","type Result={readonly [number:T extends U ? A:B]:Box<T[]>};");
add("index-3-0-0","type Result={[readonly:string]:Box<T[]>};");
add("index-3-0-1","type Result={readonly [readonly:string]:Box<T[]>};");
add("index-3-1-0","type Result={[readonly:number]:Box<T[]>};");
add("index-3-1-1","type Result={readonly [readonly:number]:Box<T[]>};");
add("index-3-2-0","type Result={[readonly:symbol]:Box<T[]>};");
add("index-3-2-1","type Result={readonly [readonly:symbol]:Box<T[]>};");
add("index-3-3-0","type Result={[readonly:`data-${string}`]:Box<T[]>};");
add("index-3-3-1","type Result={readonly [readonly:`data-${string}`]:Box<T[]>};");
add("index-3-4-0","type Result={[readonly:string | number]:Box<T[]>};");
add("index-3-4-1","type Result={readonly [readonly:string | number]:Box<T[]>};");
add("index-3-5-0","type Result={[readonly:infer U]:Box<T[]>};");
add("index-3-5-1","type Result={readonly [readonly:infer U]:Box<T[]>};");
add("index-3-6-0","type Result={[readonly:T extends U ? A:B]:Box<T[]>};");
add("index-3-6-1","type Result={readonly [readonly:T extends U ? A:B]:Box<T[]>};");
add("index-4-0-0","type Result={[await:string]:Box<T[]>};");
add("index-4-0-1","type Result={readonly [await:string]:Box<T[]>};");
add("index-4-1-0","type Result={[await:number]:Box<T[]>};");
add("index-4-1-1","type Result={readonly [await:number]:Box<T[]>};");
add("index-4-2-0","type Result={[await:symbol]:Box<T[]>};");
add("index-4-2-1","type Result={readonly [await:symbol]:Box<T[]>};");
add("index-4-3-0","type Result={[await:`data-${string}`]:Box<T[]>};");
add("index-4-3-1","type Result={readonly [await:`data-${string}`]:Box<T[]>};");
add("index-4-4-0","type Result={[await:string | number]:Box<T[]>};");
add("index-4-4-1","type Result={readonly [await:string | number]:Box<T[]>};");
add("index-4-5-0","type Result={[await:infer U]:Box<T[]>};");
add("index-4-5-1","type Result={readonly [await:infer U]:Box<T[]>};");
add("index-4-6-0","type Result={[await:T extends U ? A:B]:Box<T[]>};");
add("index-4-6-1","type Result={readonly [await:T extends U ? A:B]:Box<T[]>};");
add("index-5-0-0","type Result={[yield:string]:Box<T[]>};");
add("index-5-0-1","type Result={readonly [yield:string]:Box<T[]>};");
add("index-5-1-0","type Result={[yield:number]:Box<T[]>};");
add("index-5-1-1","type Result={readonly [yield:number]:Box<T[]>};");
add("index-5-2-0","type Result={[yield:symbol]:Box<T[]>};");
add("index-5-2-1","type Result={readonly [yield:symbol]:Box<T[]>};");
add("index-5-3-0","type Result={[yield:`data-${string}`]:Box<T[]>};");
add("index-5-3-1","type Result={readonly [yield:`data-${string}`]:Box<T[]>};");
add("index-5-4-0","type Result={[yield:string | number]:Box<T[]>};");
add("index-5-4-1","type Result={readonly [yield:string | number]:Box<T[]>};");
add("index-5-5-0","type Result={[yield:infer U]:Box<T[]>};");
add("index-5-5-1","type Result={readonly [yield:infer U]:Box<T[]>};");
add("index-5-6-0","type Result={[yield:T extends U ? A:B]:Box<T[]>};");
add("index-5-6-1","type Result={readonly [yield:T extends U ? A:B]:Box<T[]>};");
add("index-6-0-0","type Result={[this:string]:Box<T[]>};");
add("index-6-0-1","type Result={readonly [this:string]:Box<T[]>};");
add("index-6-1-0","type Result={[this:number]:Box<T[]>};");
add("index-6-1-1","type Result={readonly [this:number]:Box<T[]>};");
add("index-6-2-0","type Result={[this:symbol]:Box<T[]>};");
add("index-6-2-1","type Result={readonly [this:symbol]:Box<T[]>};");
add("index-6-3-0","type Result={[this:`data-${string}`]:Box<T[]>};");
add("index-6-3-1","type Result={readonly [this:`data-${string}`]:Box<T[]>};");
add("index-6-4-0","type Result={[this:string | number]:Box<T[]>};");
add("index-6-4-1","type Result={readonly [this:string | number]:Box<T[]>};");
add("index-6-5-0","type Result={[this:infer U]:Box<T[]>};");
add("index-6-5-1","type Result={readonly [this:infer U]:Box<T[]>};");
add("index-6-6-0","type Result={[this:T extends U ? A:B]:Box<T[]>};");
add("index-6-6-1","type Result={readonly [this:T extends U ? A:B]:Box<T[]>};");
add("index-7-0-0","type Result={[for:string]:Box<T[]>};");
add("index-7-0-1","type Result={readonly [for:string]:Box<T[]>};");
add("index-7-1-0","type Result={[for:number]:Box<T[]>};");
add("index-7-1-1","type Result={readonly [for:number]:Box<T[]>};");
add("index-7-2-0","type Result={[for:symbol]:Box<T[]>};");
add("index-7-2-1","type Result={readonly [for:symbol]:Box<T[]>};");
add("index-7-3-0","type Result={[for:`data-${string}`]:Box<T[]>};");
add("index-7-3-1","type Result={readonly [for:`data-${string}`]:Box<T[]>};");
add("index-7-4-0","type Result={[for:string | number]:Box<T[]>};");
add("index-7-4-1","type Result={readonly [for:string | number]:Box<T[]>};");
add("index-7-5-0","type Result={[for:infer U]:Box<T[]>};");
add("index-7-5-1","type Result={readonly [for:infer U]:Box<T[]>};");
add("index-7-6-0","type Result={[for:T extends U ? A:B]:Box<T[]>};");
add("index-7-6-1","type Result={readonly [for:T extends U ? A:B]:Box<T[]>};");
add("index-8-0-0","type Result={[\\u006bey:string]:Box<T[]>};");
add("index-8-0-1","type Result={readonly [\\u006bey:string]:Box<T[]>};");
add("index-8-1-0","type Result={[\\u006bey:number]:Box<T[]>};");
add("index-8-1-1","type Result={readonly [\\u006bey:number]:Box<T[]>};");
add("index-8-2-0","type Result={[\\u006bey:symbol]:Box<T[]>};");
add("index-8-2-1","type Result={readonly [\\u006bey:symbol]:Box<T[]>};");
add("index-8-3-0","type Result={[\\u006bey:`data-${string}`]:Box<T[]>};");
add("index-8-3-1","type Result={readonly [\\u006bey:`data-${string}`]:Box<T[]>};");
add("index-8-4-0","type Result={[\\u006bey:string | number]:Box<T[]>};");
add("index-8-4-1","type Result={readonly [\\u006bey:string | number]:Box<T[]>};");
add("index-8-5-0","type Result={[\\u006bey:infer U]:Box<T[]>};");
add("index-8-5-1","type Result={readonly [\\u006bey:infer U]:Box<T[]>};");
add("index-8-6-0","type Result={[\\u006bey:T extends U ? A:B]:Box<T[]>};");
add("index-8-6-1","type Result={readonly [\\u006bey:T extends U ? A:B]:Box<T[]>};");
add("index-9-0-0","type Result={[1:string]:Box<T[]>};");
add("index-9-0-1","type Result={readonly [1:string]:Box<T[]>};");
add("index-9-1-0","type Result={[1:number]:Box<T[]>};");
add("index-9-1-1","type Result={readonly [1:number]:Box<T[]>};");
add("index-9-2-0","type Result={[1:symbol]:Box<T[]>};");
add("index-9-2-1","type Result={readonly [1:symbol]:Box<T[]>};");
add("index-9-3-0","type Result={[1:`data-${string}`]:Box<T[]>};");
add("index-9-3-1","type Result={readonly [1:`data-${string}`]:Box<T[]>};");
add("index-9-4-0","type Result={[1:string | number]:Box<T[]>};");
add("index-9-4-1","type Result={readonly [1:string | number]:Box<T[]>};");
add("index-9-5-0","type Result={[1:infer U]:Box<T[]>};");
add("index-9-5-1","type Result={readonly [1:infer U]:Box<T[]>};");
add("index-9-6-0","type Result={[1:T extends U ? A:B]:Box<T[]>};");
add("index-9-6-1","type Result={readonly [1:T extends U ? A:B]:Box<T[]>};");
add("index-10-0-0","type Result={[\"key\":string]:Box<T[]>};");
add("index-10-0-1","type Result={readonly [\"key\":string]:Box<T[]>};");
add("index-10-1-0","type Result={[\"key\":number]:Box<T[]>};");
add("index-10-1-1","type Result={readonly [\"key\":number]:Box<T[]>};");
add("index-10-2-0","type Result={[\"key\":symbol]:Box<T[]>};");
add("index-10-2-1","type Result={readonly [\"key\":symbol]:Box<T[]>};");
add("index-10-3-0","type Result={[\"key\":`data-${string}`]:Box<T[]>};");
add("index-10-3-1","type Result={readonly [\"key\":`data-${string}`]:Box<T[]>};");
add("index-10-4-0","type Result={[\"key\":string | number]:Box<T[]>};");
add("index-10-4-1","type Result={readonly [\"key\":string | number]:Box<T[]>};");
add("index-10-5-0","type Result={[\"key\":infer U]:Box<T[]>};");
add("index-10-5-1","type Result={readonly [\"key\":infer U]:Box<T[]>};");
add("index-10-6-0","type Result={[\"key\":T extends U ? A:B]:Box<T[]>};");
add("index-10-6-1","type Result={readonly [\"key\":T extends U ? A:B]:Box<T[]>};");
add("index-boundary-0","type Result={[key]:T};");
add("index-boundary-1","type Result={[key string]:T};");
add("index-boundary-2","type Result={[key:string] T};");
add("index-boundary-3","type Result={[key:string]:};");
add("index-boundary-4","type Result={[key?:string]:T};");
add("index-boundary-5","type Result={[...key:string]:T};");
add("index-boundary-6","type Result={[a:string,b:number]:T};");
add("index-boundary-7","type Result={[key:string]:T; other:U};");
add("index-boundary-8","type Result={readonly [key:string]:T; [next:number]:U};");
add("index-boundary-9","type Result={[key in K]:T};");
add("index-boundary-10","type Result={[key:string]:{[nested:number]:T}};");
add("index-boundary-11","type Result={[key:string]:()=>T};");
add("index-boundary-12","type Result={[key:string]:T\nother:U};");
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
const ordinary = output => !output.error && !output.signal && (output.status===0 || output.status===1);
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
 console.log(`${cases.length} type-index probes pass for AST/HIR, ${report.exactAstComparisons} exact AST comparisons, ${report.nodeDisagreements.length} Node/reference disagreements retained`);
}finally{rmSync(directory,{recursive:true,force:true});}
