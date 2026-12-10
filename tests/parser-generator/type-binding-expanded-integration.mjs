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
assert.ok(astArg && hirArg && reportArg, 'usage: type-binding-expanded-integration.mjs AST HIR REPORT [OLD_AST OLD_HIR]');
const require = createRequire(new URL('../../benchmarks/typescript-ast-oracle/package.json', import.meta.url));
const { parse } = require('@typescript-eslint/typescript-estree');
assert.equal(require('typescript').version, '6.0.3');
assert.equal(require('@typescript-eslint/typescript-estree/package.json').version, '8.71.2');
const checkers = { ast: resolve(astArg), hir: resolve(hirArg) };
const baseline = oldAst && oldHir ? { ast: resolve(oldAst), hir: resolve(oldHir) } : {};
const hash = file => createHash('sha256').update(readFileSync(file)).digest('hex');
const cases=[],add=(name,source,dialect='ts')=>cases.push({name,source,dialect});



const patterns=['{}','[]','{x}','{x:y}','{x=1}','{x:y=1}','{x:{y}}','{x:[y,,z]}','{[key]:x}','{[f()]:x}','{"x":y}','{123:x}','{x,...rest}','{...rest}','[x]','[x,y]','[,x,,y,]','[x=1]','[{x},[y]]','[...rest]','[x,...rest]','[...[x,y]]','[...{x}]','{π}','{\\u0078}','{x:π}','{x:\\u0079}','{default:x}','{await:x}','{this:x}','{x,y=2,...rest}','{[key]:{x=1},y:[z]}','{...{x}}','{x,...rest,y}','[...rest,x]','[x,...rest,]','{[key]}','{"x"}','{123}','{x:for}','[for]','{for}','{x:\\u0066or}','{x:}','[x,,','{x','[... ]'];
const contexts=[p=>'type Result=('+p+':T)=>U;',p=>'type Result=new ('+p+':T)=>U;',p=>'type Result={method('+p+':T):U};',p=>'type Result={('+p+':T):U};',p=>'function f('+p+':T):U {return value;}',p=>'const f=('+p+':T):U=>value;'];
for(const[i,pattern]of patterns.entries())for(const[j,context]of contexts.entries())add('binding-pattern-'+i+'-'+j,context(pattern));
for(const[i,source]of ['type Result=({x}:T,...rest:U[])=>V;','type Result=([x]:T,y?:U)=>V;','type Result=<T extends {x:U}>({x:{y=1},...rest}:T)=>U;','type Result=({[()=> /)/]:value}:T)=>U;','type Result=({[key]:value=1}:T)=>U;','type Result=({get:value,set:other,readonly:last}:T)=>U;','type Result=({await}:T)=>U;','type Result=({yield}:T)=>U;','type Result=({x=()=>({y:1})}:T)=>U;','type Result=([{x},...rest]:T)=>U;'].entries())add('binding-boundary-'+i,source);


const propertyKeys=['.1','.1e2','1n','0xFn','1_000n','"x"',"''",'default','π','\\u0066or','[key]'];
for(const[i,key]of propertyKeys.entries())for(const[j,value]of ['value','[x]','{x}'].entries())for(const[k,context]of contexts.entries())add('binding-key-'+i+'-'+j+'-'+k,context('{'+key+':'+value+'}'));
const bindingWords=['for','class','enum','this','const','new','default','true','false','null','let','await','yield','static','interface','private','public','async','π','\\u0066or'];
for(const[i,word]of bindingWords.entries())for(const[j,pattern]of ['{'+word+'}','{x:'+word+'}','{'+word+':value}'].entries())for(const[k,context]of contexts.entries())add('binding-word-'+i+'-'+j+'-'+k,context(pattern));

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
 console.log(`${cases.length} binding-pattern probes pass for AST/HIR, ${report.exactAstComparisons} exact AST comparisons, ${report.nodeDisagreements.length} Node/reference disagreements retained`);
}finally{rmSync(directory,{recursive:true,force:true});}
