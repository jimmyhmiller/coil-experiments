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
assert.ok(astArg && hirArg && reportArg, 'usage: type-tuple-integration.mjs AST HIR REPORT [OLD_AST OLD_HIR]');
const require = createRequire(new URL('../../benchmarks/typescript-ast-oracle/package.json', import.meta.url));
const { parse } = require('@typescript-eslint/typescript-estree');
assert.equal(require('typescript').version, '6.0.3');
assert.equal(require('@typescript-eslint/typescript-estree/package.json').version, '8.71.2');
const checkers = { ast: resolve(astArg), hir: resolve(hirArg) };
const baseline = oldAst && oldHir ? { ast: resolve(oldAst), hir: resolve(oldHir) } : {};
const hash = file => createHash('sha256').update(readFileSync(file)).digest('hex');
const cases=[],add=(name,source,dialect='ts')=>cases.push({name,source,dialect});
add("tuple-0-0","type Result=[T];");
add("tuple-0-1","type Result=[T,T];");
add("tuple-0-2","type Result=[T,U?];");
add("tuple-0-3","type Result=[T,...U[]];");
add("tuple-0-4","type Result=[T,next:U];");
add("tuple-0-5","type Result=[T,next?:U];");
add("tuple-0-6","type Result=[T,...next:U[]];");
add("tuple-1-0","type Result=[T?];");
add("tuple-1-1","type Result=[T?,T];");
add("tuple-1-2","type Result=[T?,U?];");
add("tuple-1-3","type Result=[T?,...U[]];");
add("tuple-1-4","type Result=[T?,next:U];");
add("tuple-1-5","type Result=[T?,next?:U];");
add("tuple-1-6","type Result=[T?,...next:U[]];");
add("tuple-2-0","type Result=[...T[]];");
add("tuple-2-1","type Result=[...T[],T];");
add("tuple-2-2","type Result=[...T[],U?];");
add("tuple-2-3","type Result=[...T[],...U[]];");
add("tuple-2-4","type Result=[...T[],next:U];");
add("tuple-2-5","type Result=[...T[],next?:U];");
add("tuple-2-6","type Result=[...T[],...next:U[]];");
add("tuple-3-0","type Result=[name:T];");
add("tuple-3-1","type Result=[name:T,T];");
add("tuple-3-2","type Result=[name:T,U?];");
add("tuple-3-3","type Result=[name:T,...U[]];");
add("tuple-3-4","type Result=[name:T,next:U];");
add("tuple-3-5","type Result=[name:T,next?:U];");
add("tuple-3-6","type Result=[name:T,...next:U[]];");
add("tuple-4-0","type Result=[name?:T];");
add("tuple-4-1","type Result=[name?:T,T];");
add("tuple-4-2","type Result=[name?:T,U?];");
add("tuple-4-3","type Result=[name?:T,...U[]];");
add("tuple-4-4","type Result=[name?:T,next:U];");
add("tuple-4-5","type Result=[name?:T,next?:U];");
add("tuple-4-6","type Result=[name?:T,...next:U[]];");
add("tuple-5-0","type Result=[...name:T[]];");
add("tuple-5-1","type Result=[...name:T[],T];");
add("tuple-5-2","type Result=[...name:T[],U?];");
add("tuple-5-3","type Result=[...name:T[],...U[]];");
add("tuple-5-4","type Result=[...name:T[],next:U];");
add("tuple-5-5","type Result=[...name:T[],next?:U];");
add("tuple-5-6","type Result=[...name:T[],...next:U[]];");
add("tuple-6-0","type Result=[...name?:T[]];");
add("tuple-6-1","type Result=[...name?:T[],T];");
add("tuple-6-2","type Result=[...name?:T[],U?];");
add("tuple-6-3","type Result=[...name?:T[],...U[]];");
add("tuple-6-4","type Result=[...name?:T[],next:U];");
add("tuple-6-5","type Result=[...name?:T[],next?:U];");
add("tuple-6-6","type Result=[...name?:T[],...next:U[]];");
add("tuple-7-0","type Result=[π:T];");
add("tuple-7-1","type Result=[π:T,T];");
add("tuple-7-2","type Result=[π:T,U?];");
add("tuple-7-3","type Result=[π:T,...U[]];");
add("tuple-7-4","type Result=[π:T,next:U];");
add("tuple-7-5","type Result=[π:T,next?:U];");
add("tuple-7-6","type Result=[π:T,...next:U[]];");
add("tuple-8-0","type Result=[\\u006eame:T];");
add("tuple-8-1","type Result=[\\u006eame:T,T];");
add("tuple-8-2","type Result=[\\u006eame:T,U?];");
add("tuple-8-3","type Result=[\\u006eame:T,...U[]];");
add("tuple-8-4","type Result=[\\u006eame:T,next:U];");
add("tuple-8-5","type Result=[\\u006eame:T,next?:U];");
add("tuple-8-6","type Result=[\\u006eame:T,...next:U[]];");
add("tuple-9-0","type Result=[this:T];");
add("tuple-9-1","type Result=[this:T,T];");
add("tuple-9-2","type Result=[this:T,U?];");
add("tuple-9-3","type Result=[this:T,...U[]];");
add("tuple-9-4","type Result=[this:T,next:U];");
add("tuple-9-5","type Result=[this:T,next?:U];");
add("tuple-9-6","type Result=[this:T,...next:U[]];");
add("tuple-10-0","type Result=[1:T];");
add("tuple-10-1","type Result=[1:T,T];");
add("tuple-10-2","type Result=[1:T,U?];");
add("tuple-10-3","type Result=[1:T,...U[]];");
add("tuple-10-4","type Result=[1:T,next:U];");
add("tuple-10-5","type Result=[1:T,next?:U];");
add("tuple-10-6","type Result=[1:T,...next:U[]];");
add("tuple-11-0","type Result=[name:infer U];");
add("tuple-11-1","type Result=[name:infer U,T];");
add("tuple-11-2","type Result=[name:infer U,U?];");
add("tuple-11-3","type Result=[name:infer U,...U[]];");
add("tuple-11-4","type Result=[name:infer U,next:U];");
add("tuple-11-5","type Result=[name:infer U,next?:U];");
add("tuple-11-6","type Result=[name:infer U,...next:U[]];");
add("tuple-12-0","type Result=[name:T extends U?A:B];");
add("tuple-12-1","type Result=[name:T extends U?A:B,T];");
add("tuple-12-2","type Result=[name:T extends U?A:B,U?];");
add("tuple-12-3","type Result=[name:T extends U?A:B,...U[]];");
add("tuple-12-4","type Result=[name:T extends U?A:B,next:U];");
add("tuple-12-5","type Result=[name:T extends U?A:B,next?:U];");
add("tuple-12-6","type Result=[name:T extends U?A:B,...next:U[]];");
add("tuple-13-0","type Result=[name:()=>T];");
add("tuple-13-1","type Result=[name:()=>T,T];");
add("tuple-13-2","type Result=[name:()=>T,U?];");
add("tuple-13-3","type Result=[name:()=>T,...U[]];");
add("tuple-13-4","type Result=[name:()=>T,next:U];");
add("tuple-13-5","type Result=[name:()=>T,next?:U];");
add("tuple-13-6","type Result=[name:()=>T,...next:U[]];");
add("tuple-boundary-0","type Result=[];");
add("tuple-boundary-1","type Result=[T,];");
add("tuple-boundary-2","type Result=[,T];");
add("tuple-boundary-3","type Result=[T,,U];");
add("tuple-boundary-4","type Result=[name:T,];");
add("tuple-boundary-5","type Result=[T?,U];");
add("tuple-boundary-6","type Result=[...T[],...U[]];");
add("tuple-boundary-7","type Result=[name?:T,...rest:U[],next:V];");
add("tuple-boundary-8","type Result=[...rest:T[],next?:U];");
add("tuple-boundary-9","type Result=[name:T?,next:U];");
add("tuple-boundary-10","type Result=[name:...T[]];");
add("tuple-boundary-11","type Result=[name /*a*/ ? /*b*/ :T];");
add("tuple-boundary-12","type Result=[name\n:\nT];");
add("tuple-boundary-13","type Result=[[T?],...U[]];");
add("tuple-boundary-14","type Result=[readonly T[],key:U];");
add("tuple-boundary-15","type Result=[\"name\":T];");
add("tuple-boundary-16","type Result=[name??:T];");
add("tuple-boundary-17","type Result=[name:];");
add("tuple-boundary-18","type Result=[...T?];");
add("tuple-boundary-19","type Result=[...name:T[]?];");
add("fixture-typescript-tuple-multiple-rest.ts","type Broken = [...string[], ...number[]];\n");
add("fixture-typescript-tuple-mixed-labels.ts","type Broken = [first: string, number];\n");
add("fixture-typescript-tuple-required-after-optional.ts","type Broken = [string?, number];\n");
add("rest-adjacency-0","type Result=[. . .T[]];");
add("rest-adjacency-1","type Result=[. /*gap*/ . .name:T[]];");
add("rest-adjacency-2","type Result=[... /*gap*/ name:T[]];");
add("rest-adjacency-3","type Result=[...\nT[]];");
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
 console.log(`${cases.length} type-tuple probes pass for AST/HIR, ${report.exactAstComparisons} exact AST comparisons, ${report.nodeDisagreements.length} Node/reference disagreements retained`);
}finally{rmSync(directory,{recursive:true,force:true});}
