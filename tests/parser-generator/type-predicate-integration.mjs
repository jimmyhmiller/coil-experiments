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
assert.ok(astArg && hirArg && reportArg, 'usage: type-predicate-integration.mjs AST HIR REPORT [OLD_AST OLD_HIR]');
const require = createRequire(new URL('../../benchmarks/typescript-ast-oracle/package.json', import.meta.url));
const { parse } = require('@typescript-eslint/typescript-estree');
assert.equal(require('typescript').version, '6.0.3');
assert.equal(require('@typescript-eslint/typescript-estree/package.json').version, '8.71.2');
const checkers = { ast: resolve(astArg), hir: resolve(hirArg) };
const baseline = oldAst && oldHir ? { ast: resolve(oldAst), hir: resolve(oldHir) } : {};
const hash = file => createHash('sha256').update(readFileSync(file)).digest('hex');
const cases=[],add=(name,source,dialect='ts')=>cases.push({name,source,dialect});
add("predicate-0-0-0","function check(value: unknown): value is T { throw 0; }");
add("predicate-0-0-1","function check(value: unknown): asserts value { throw 0; }");
add("predicate-0-0-2","function check(value: unknown): asserts value is T { throw 0; }");
add("predicate-0-1-0","function check(value: unknown): value is infer U { throw 0; }");
add("predicate-0-1-1","function check(value: unknown): asserts value { throw 0; }");
add("predicate-0-1-2","function check(value: unknown): asserts value is infer U { throw 0; }");
add("predicate-0-2-0","function check(value: unknown): value is T extends U ? A:B { throw 0; }");
add("predicate-0-2-1","function check(value: unknown): asserts value { throw 0; }");
add("predicate-0-2-2","function check(value: unknown): asserts value is T extends U ? A:B { throw 0; }");
add("predicate-0-3-0","function check(value: unknown): value is readonly T[] { throw 0; }");
add("predicate-0-3-1","function check(value: unknown): asserts value { throw 0; }");
add("predicate-0-3-2","function check(value: unknown): asserts value is readonly T[] { throw 0; }");
add("predicate-1-0-0","function check(value: unknown): this is T { throw 0; }");
add("predicate-1-0-1","function check(value: unknown): asserts this { throw 0; }");
add("predicate-1-0-2","function check(value: unknown): asserts this is T { throw 0; }");
add("predicate-1-1-0","function check(value: unknown): this is infer U { throw 0; }");
add("predicate-1-1-1","function check(value: unknown): asserts this { throw 0; }");
add("predicate-1-1-2","function check(value: unknown): asserts this is infer U { throw 0; }");
add("predicate-1-2-0","function check(value: unknown): this is T extends U ? A:B { throw 0; }");
add("predicate-1-2-1","function check(value: unknown): asserts this { throw 0; }");
add("predicate-1-2-2","function check(value: unknown): asserts this is T extends U ? A:B { throw 0; }");
add("predicate-1-3-0","function check(value: unknown): this is readonly T[] { throw 0; }");
add("predicate-1-3-1","function check(value: unknown): asserts this { throw 0; }");
add("predicate-1-3-2","function check(value: unknown): asserts this is readonly T[] { throw 0; }");
add("predicate-2-0-0","function check(value: unknown): value.name is T { throw 0; }");
add("predicate-2-0-1","function check(value: unknown): asserts value.name { throw 0; }");
add("predicate-2-0-2","function check(value: unknown): asserts value.name is T { throw 0; }");
add("predicate-2-1-0","function check(value: unknown): value.name is infer U { throw 0; }");
add("predicate-2-1-1","function check(value: unknown): asserts value.name { throw 0; }");
add("predicate-2-1-2","function check(value: unknown): asserts value.name is infer U { throw 0; }");
add("predicate-2-2-0","function check(value: unknown): value.name is T extends U ? A:B { throw 0; }");
add("predicate-2-2-1","function check(value: unknown): asserts value.name { throw 0; }");
add("predicate-2-2-2","function check(value: unknown): asserts value.name is T extends U ? A:B { throw 0; }");
add("predicate-2-3-0","function check(value: unknown): value.name is readonly T[] { throw 0; }");
add("predicate-2-3-1","function check(value: unknown): asserts value.name { throw 0; }");
add("predicate-2-3-2","function check(value: unknown): asserts value.name is readonly T[] { throw 0; }");
add("predicate-3-0-0","function check(value: unknown): Box<T> is T { throw 0; }");
add("predicate-3-0-1","function check(value: unknown): asserts Box<T> { throw 0; }");
add("predicate-3-0-2","function check(value: unknown): asserts Box<T> is T { throw 0; }");
add("predicate-3-1-0","function check(value: unknown): Box<T> is infer U { throw 0; }");
add("predicate-3-1-1","function check(value: unknown): asserts Box<T> { throw 0; }");
add("predicate-3-1-2","function check(value: unknown): asserts Box<T> is infer U { throw 0; }");
add("predicate-3-2-0","function check(value: unknown): Box<T> is T extends U ? A:B { throw 0; }");
add("predicate-3-2-1","function check(value: unknown): asserts Box<T> { throw 0; }");
add("predicate-3-2-2","function check(value: unknown): asserts Box<T> is T extends U ? A:B { throw 0; }");
add("predicate-3-3-0","function check(value: unknown): Box<T> is readonly T[] { throw 0; }");
add("predicate-3-3-1","function check(value: unknown): asserts Box<T> { throw 0; }");
add("predicate-3-3-2","function check(value: unknown): asserts Box<T> is readonly T[] { throw 0; }");
add("predicate-4-0-0","function check(value: unknown): (value) is T { throw 0; }");
add("predicate-4-0-1","function check(value: unknown): asserts (value) { throw 0; }");
add("predicate-4-0-2","function check(value: unknown): asserts (value) is T { throw 0; }");
add("predicate-4-1-0","function check(value: unknown): (value) is infer U { throw 0; }");
add("predicate-4-1-1","function check(value: unknown): asserts (value) { throw 0; }");
add("predicate-4-1-2","function check(value: unknown): asserts (value) is infer U { throw 0; }");
add("predicate-4-2-0","function check(value: unknown): (value) is T extends U ? A:B { throw 0; }");
add("predicate-4-2-1","function check(value: unknown): asserts (value) { throw 0; }");
add("predicate-4-2-2","function check(value: unknown): asserts (value) is T extends U ? A:B { throw 0; }");
add("predicate-4-3-0","function check(value: unknown): (value) is readonly T[] { throw 0; }");
add("predicate-4-3-1","function check(value: unknown): asserts (value) { throw 0; }");
add("predicate-4-3-2","function check(value: unknown): asserts (value) is readonly T[] { throw 0; }");
add("predicate-5-0-0","function check(value: unknown): string is T { throw 0; }");
add("predicate-5-0-1","function check(value: unknown): asserts string { throw 0; }");
add("predicate-5-0-2","function check(value: unknown): asserts string is T { throw 0; }");
add("predicate-5-1-0","function check(value: unknown): string is infer U { throw 0; }");
add("predicate-5-1-1","function check(value: unknown): asserts string { throw 0; }");
add("predicate-5-1-2","function check(value: unknown): asserts string is infer U { throw 0; }");
add("predicate-5-2-0","function check(value: unknown): string is T extends U ? A:B { throw 0; }");
add("predicate-5-2-1","function check(value: unknown): asserts string { throw 0; }");
add("predicate-5-2-2","function check(value: unknown): asserts string is T extends U ? A:B { throw 0; }");
add("predicate-5-3-0","function check(value: unknown): string is readonly T[] { throw 0; }");
add("predicate-5-3-1","function check(value: unknown): asserts string { throw 0; }");
add("predicate-5-3-2","function check(value: unknown): asserts string is readonly T[] { throw 0; }");
add("predicate-6-0-0","function check(value: unknown): unknown is T { throw 0; }");
add("predicate-6-0-1","function check(value: unknown): asserts unknown { throw 0; }");
add("predicate-6-0-2","function check(value: unknown): asserts unknown is T { throw 0; }");
add("predicate-6-1-0","function check(value: unknown): unknown is infer U { throw 0; }");
add("predicate-6-1-1","function check(value: unknown): asserts unknown { throw 0; }");
add("predicate-6-1-2","function check(value: unknown): asserts unknown is infer U { throw 0; }");
add("predicate-6-2-0","function check(value: unknown): unknown is T extends U ? A:B { throw 0; }");
add("predicate-6-2-1","function check(value: unknown): asserts unknown { throw 0; }");
add("predicate-6-2-2","function check(value: unknown): asserts unknown is T extends U ? A:B { throw 0; }");
add("predicate-6-3-0","function check(value: unknown): unknown is readonly T[] { throw 0; }");
add("predicate-6-3-1","function check(value: unknown): asserts unknown { throw 0; }");
add("predicate-6-3-2","function check(value: unknown): asserts unknown is readonly T[] { throw 0; }");
add("predicate-7-0-0","function check(value: unknown): true is T { throw 0; }");
add("predicate-7-0-1","function check(value: unknown): asserts true { throw 0; }");
add("predicate-7-0-2","function check(value: unknown): asserts true is T { throw 0; }");
add("predicate-7-1-0","function check(value: unknown): true is infer U { throw 0; }");
add("predicate-7-1-1","function check(value: unknown): asserts true { throw 0; }");
add("predicate-7-1-2","function check(value: unknown): asserts true is infer U { throw 0; }");
add("predicate-7-2-0","function check(value: unknown): true is T extends U ? A:B { throw 0; }");
add("predicate-7-2-1","function check(value: unknown): asserts true { throw 0; }");
add("predicate-7-2-2","function check(value: unknown): asserts true is T extends U ? A:B { throw 0; }");
add("predicate-7-3-0","function check(value: unknown): true is readonly T[] { throw 0; }");
add("predicate-7-3-1","function check(value: unknown): asserts true { throw 0; }");
add("predicate-7-3-2","function check(value: unknown): asserts true is readonly T[] { throw 0; }");
add("predicate-8-0-0","function check(value: unknown): typeof value is T { throw 0; }");
add("predicate-8-0-1","function check(value: unknown): asserts typeof value { throw 0; }");
add("predicate-8-0-2","function check(value: unknown): asserts typeof value is T { throw 0; }");
add("predicate-8-1-0","function check(value: unknown): typeof value is infer U { throw 0; }");
add("predicate-8-1-1","function check(value: unknown): asserts typeof value { throw 0; }");
add("predicate-8-1-2","function check(value: unknown): asserts typeof value is infer U { throw 0; }");
add("predicate-8-2-0","function check(value: unknown): typeof value is T extends U ? A:B { throw 0; }");
add("predicate-8-2-1","function check(value: unknown): asserts typeof value { throw 0; }");
add("predicate-8-2-2","function check(value: unknown): asserts typeof value is T extends U ? A:B { throw 0; }");
add("predicate-8-3-0","function check(value: unknown): typeof value is readonly T[] { throw 0; }");
add("predicate-8-3-1","function check(value: unknown): asserts typeof value { throw 0; }");
add("predicate-8-3-2","function check(value: unknown): asserts typeof value is readonly T[] { throw 0; }");
add("predicate-9-0-0","function check(value: unknown): keyof T is T { throw 0; }");
add("predicate-9-0-1","function check(value: unknown): asserts keyof T { throw 0; }");
add("predicate-9-0-2","function check(value: unknown): asserts keyof T is T { throw 0; }");
add("predicate-9-1-0","function check(value: unknown): keyof T is infer U { throw 0; }");
add("predicate-9-1-1","function check(value: unknown): asserts keyof T { throw 0; }");
add("predicate-9-1-2","function check(value: unknown): asserts keyof T is infer U { throw 0; }");
add("predicate-9-2-0","function check(value: unknown): keyof T is T extends U ? A:B { throw 0; }");
add("predicate-9-2-1","function check(value: unknown): asserts keyof T { throw 0; }");
add("predicate-9-2-2","function check(value: unknown): asserts keyof T is T extends U ? A:B { throw 0; }");
add("predicate-9-3-0","function check(value: unknown): keyof T is readonly T[] { throw 0; }");
add("predicate-9-3-1","function check(value: unknown): asserts keyof T { throw 0; }");
add("predicate-9-3-2","function check(value: unknown): asserts keyof T is readonly T[] { throw 0; }");
add("predicate-10-0-0","function check(value: unknown): value | other is T { throw 0; }");
add("predicate-10-0-1","function check(value: unknown): asserts value | other { throw 0; }");
add("predicate-10-0-2","function check(value: unknown): asserts value | other is T { throw 0; }");
add("predicate-10-1-0","function check(value: unknown): value | other is infer U { throw 0; }");
add("predicate-10-1-1","function check(value: unknown): asserts value | other { throw 0; }");
add("predicate-10-1-2","function check(value: unknown): asserts value | other is infer U { throw 0; }");
add("predicate-10-2-0","function check(value: unknown): value | other is T extends U ? A:B { throw 0; }");
add("predicate-10-2-1","function check(value: unknown): asserts value | other { throw 0; }");
add("predicate-10-2-2","function check(value: unknown): asserts value | other is T extends U ? A:B { throw 0; }");
add("predicate-10-3-0","function check(value: unknown): value | other is readonly T[] { throw 0; }");
add("predicate-10-3-1","function check(value: unknown): asserts value | other { throw 0; }");
add("predicate-10-3-2","function check(value: unknown): asserts value | other is readonly T[] { throw 0; }");
add("predicate-11-0-0","function check(value: unknown): value[] is T { throw 0; }");
add("predicate-11-0-1","function check(value: unknown): asserts value[] { throw 0; }");
add("predicate-11-0-2","function check(value: unknown): asserts value[] is T { throw 0; }");
add("predicate-11-1-0","function check(value: unknown): value[] is infer U { throw 0; }");
add("predicate-11-1-1","function check(value: unknown): asserts value[] { throw 0; }");
add("predicate-11-1-2","function check(value: unknown): asserts value[] is infer U { throw 0; }");
add("predicate-11-2-0","function check(value: unknown): value[] is T extends U ? A:B { throw 0; }");
add("predicate-11-2-1","function check(value: unknown): asserts value[] { throw 0; }");
add("predicate-11-2-2","function check(value: unknown): asserts value[] is T extends U ? A:B { throw 0; }");
add("predicate-11-3-0","function check(value: unknown): value[] is readonly T[] { throw 0; }");
add("predicate-11-3-1","function check(value: unknown): asserts value[] { throw 0; }");
add("predicate-11-3-2","function check(value: unknown): asserts value[] is readonly T[] { throw 0; }");
add("predicate-12-0-0","function check(value: unknown): \\u0076alue is T { throw 0; }");
add("predicate-12-0-1","function check(value: unknown): asserts \\u0076alue { throw 0; }");
add("predicate-12-0-2","function check(value: unknown): asserts \\u0076alue is T { throw 0; }");
add("predicate-12-1-0","function check(value: unknown): \\u0076alue is infer U { throw 0; }");
add("predicate-12-1-1","function check(value: unknown): asserts \\u0076alue { throw 0; }");
add("predicate-12-1-2","function check(value: unknown): asserts \\u0076alue is infer U { throw 0; }");
add("predicate-12-2-0","function check(value: unknown): \\u0076alue is T extends U ? A:B { throw 0; }");
add("predicate-12-2-1","function check(value: unknown): asserts \\u0076alue { throw 0; }");
add("predicate-12-2-2","function check(value: unknown): asserts \\u0076alue is T extends U ? A:B { throw 0; }");
add("predicate-12-3-0","function check(value: unknown): \\u0076alue is readonly T[] { throw 0; }");
add("predicate-12-3-1","function check(value: unknown): asserts \\u0076alue { throw 0; }");
add("predicate-12-3-2","function check(value: unknown): asserts \\u0076alue is readonly T[] { throw 0; }");
add("predicate-13-0-0","function check(value: unknown): \\u0074his is T { throw 0; }");
add("predicate-13-0-1","function check(value: unknown): asserts \\u0074his { throw 0; }");
add("predicate-13-0-2","function check(value: unknown): asserts \\u0074his is T { throw 0; }");
add("predicate-13-1-0","function check(value: unknown): \\u0074his is infer U { throw 0; }");
add("predicate-13-1-1","function check(value: unknown): asserts \\u0074his { throw 0; }");
add("predicate-13-1-2","function check(value: unknown): asserts \\u0074his is infer U { throw 0; }");
add("predicate-13-2-0","function check(value: unknown): \\u0074his is T extends U ? A:B { throw 0; }");
add("predicate-13-2-1","function check(value: unknown): asserts \\u0074his { throw 0; }");
add("predicate-13-2-2","function check(value: unknown): asserts \\u0074his is T extends U ? A:B { throw 0; }");
add("predicate-13-3-0","function check(value: unknown): \\u0074his is readonly T[] { throw 0; }");
add("predicate-13-3-1","function check(value: unknown): asserts \\u0074his { throw 0; }");
add("predicate-13-3-2","function check(value: unknown): asserts \\u0074his is readonly T[] { throw 0; }");
add("predicate-boundary-0","function check(value: unknown): assertsThing { throw 0; }");
add("predicate-boundary-1","function check(value: unknown): isThing { throw 0; }");
add("predicate-boundary-2","function check(value: unknown): asserts { throw 0; }");
add("predicate-boundary-3","function check(value: unknown): asserts value is { throw 0; }");
add("predicate-boundary-4","function check(value: unknown): value is { throw 0; }");
add("predicate-boundary-5","function check(value: unknown): asserts this { throw 0; }");
add("predicate-boundary-6","function check(value: unknown): asserts this is T { throw 0; }");
add("predicate-boundary-7","function check(value: unknown): this is T { throw 0; }");
add("predicate-boundary-8","function check(value: unknown): value\nis T { throw 0; }");
add("predicate-boundary-9","function check(value: unknown): asserts\nvalue { throw 0; }");
add("predicate-boundary-10","function check(value: unknown): value \\u0069s T { throw 0; }");
add("predicate-boundary-11","function check(value: unknown): \\u0061sserts value { throw 0; }");
add("predicate-boundary-12","function check(value: unknown): asserts value \\u0069s T { throw 0; }");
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
 console.log(`${cases.length} type-predicate probes pass for AST/HIR, ${report.exactAstComparisons} exact AST comparisons, ${report.nodeDisagreements.length} Node/reference disagreements retained`);
}finally{rmSync(directory,{recursive:true,force:true});}
