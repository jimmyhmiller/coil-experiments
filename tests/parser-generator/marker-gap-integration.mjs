// Independent syntax-only and complete-tree probes for postfix folding.
// Typed cases are labeled explicitly; Node is only a JavaScript cross-check.
// ESTree supplies syntax/complete-tree checks. Node module syntax checking is
// a secondary oracle; it compiles the original program without executing it.
// Preserve every disagreement; no frontend cases are skipped.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
const [astArg, hirArg, reportArg, oldAst, oldHir] = process.argv.slice(2);
assert.ok(astArg && hirArg && reportArg, 'usage: marker-gap-integration.mjs AST HIR REPORT [OLD_AST OLD_HIR]');
const require = createRequire(new URL('../../benchmarks/typescript-ast-oracle/package.json', import.meta.url));
const { parse } = require('@typescript-eslint/typescript-estree');
assert.equal(require('typescript').version, '6.0.3');
assert.equal(require('@typescript-eslint/typescript-estree/package.json').version, '8.71.2');
const checkers = { ast: resolve(astArg), hir: resolve(hirArg) };
const baseline = oldAst && oldHir ? { ast: resolve(oldAst), hir: resolve(oldHir) } : {};
const hash = file => createHash('sha256').update(readFileSync(file)).digest('hex');
const cases=[],add=(name,source,dialect='js')=>cases.push({name,source,dialect});
const bases=['input','(input)','((input))','fn()','object.field','object[key]','[input]','({value:input})','(input+1)','(ready?left:right)','(function(){})','(()=>input)'];
const suffixes=['.field','[key]','(input)','?.field','?.[key]','?.(input)','.field(input)[key]','?.field[key](input)','?.field?.method(input)','[key].method(input)','(input).field','[key](input).field'];
for(const[i,base]of bases.entries())for(const[j,suffix]of suffixes.entries())add('chain-'+i+'-'+j,'const result='+base+suffix+';');
for(const[i,expression]of ['input++','input--','input + other','input - other','input != other','input !== other','input == other','input <= other','input < other','input << other','input ** other','input + +other','input - -other','input\n++other','input/*gap*/++','input/*\n*/++other','input?.field','(input?.field).other','input?.field.other()','input?.(value).field','input?.field\n.other','input\nsecond','input\narray','input\nsomething'].entries())add('boundary-'+i,'const result='+expression+';');
for(const[i,expression]of ['input as T','input satisfies T','input?.field as T','input?.field satisfies T','input!.field','input?.field!.method()','input<T>(value)','input<T>?.(value)','input?.field<T>(value)','input as T as U','input?.field as T satisfies U','input!.field<T>(value)','input! != other','input! !== other','input!!=other','input! /*gap*/=other','input! ==other'].entries())add('typescript-'+i,'const result='+expression+';','ts');
for(const[i,expression]of ['input.','input?.','input[ ]','input?.[ ]','input(,)','input?.(,)','input..field','input?.?.field','input.[key]','input?.[key','input.field(','input[foo + ]','input as','input satisfies','input<T>('].entries())add('malformed-'+i,'const result='+expression+';',i>=12?'ts':'js');

const gaps=[""," ","\t","\u000b","\f"," "," "," "," "," "," "," "," "," "," "," "," "," "," "," ","　","﻿","\n","\r","\r\n"," "," ","/**/","/* text */","/* /*/","/*\n*/","/* */","/* */","// comment\n"];
for(const[i,gap]of gaps.entries())for(const operator of ['+','-']){
 add('gap-postfix-'+i+'-'+operator,'const result=(input)'+gap+operator+operator+';');
 add('gap-separated-'+i+'-'+operator,'const result=(input)'+operator+gap+operator+'other;');
}
for(const[i,expression]of ['input?.field++','input?.field.other++','input?.[key].field--','input?.().field++','(input?.field).other++','((input?.[key])).field--'].entries())add('optional-update-'+i,'const result='+expression+';');
for(const[i,expression]of ['input?.field!++','input?.field!.other++','(input?.field!).other++'].entries())add('typed-optional-update-'+i,'const result='+expression+';','ts');
add('non-null-line-break','const result=(input)\n!other;');
add('non-null-comment-line-break','const result=(input)/*\n*/!other;');
add('non-null-no-gap-control','const result=(input)!;','ts');
for(const[i,gap]of gaps.entries()){
 add('marker-terminal-'+i,'const result=(input)'+gap+'!;','ts');
 add('marker-not-statement-'+i,'const result=(input)'+gap+'!other;');
 add('marker-member-'+i,'const result=(input)'+gap+'!.field;','ts');
}
function normalize(value) {
 if (typeof value === 'bigint' || typeof value === 'number' && !Number.isFinite(value) || value instanceof RegExp) return null;
 if (Array.isArray(value)) return value.map(normalize);
 if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().filter(k => value[k] !== undefined).map(k => [k, normalize(value[k])]));
 return value;
}
const report = { fullMigrationComplete: false, nodeVersion: process.version, checkerHashes: Object.fromEntries(Object.entries(checkers).map(([k,p])=>[k,hash(p)])), baselineHashes: Object.fromEntries(Object.entries(baseline).map(([k,p])=>[k,hash(p)])), cases: [], differences: [], baselineDifferences: [], baselineAstComparisons: [], exactAstComparisons: 0, syntaxOracle: "TypeScript-ESTree 8.71.2 / TypeScript 6.0.3", nodeOracle: "node --check --input-type=module", nodeDisagreements: [], referenceRejections: [] };
const directory = mkdtempSync(join(tmpdir(), 'coil-marker-gap-'));
const run = (binary, file, args = []) => { const r = spawnSync(binary, [file, ...args], { encoding:'utf8', timeout:15000, maxBuffer:16*1024*1024 }); assert.ifError(r.error); assert.equal(r.signal,null); assert.ok(r.status===0||r.status===1); return {status:r.status,stdout:r.stdout,stderr:r.stderr}; };
try {
 for (const {name,source,dialect} of cases) {
  let reference, referenceError=null;
  let nodeAccepts=null;
  if(dialect==='js'){const nodeCheck=spawnSync(process.execPath,['--check','--input-type=module'],{input:source,encoding:'utf8',timeout:15000,maxBuffer:1024*1024});assert.ifError(nodeCheck.error);assert.equal(nodeCheck.signal,null);assert.ok(nodeCheck.status===0||nodeCheck.status===1);if(nodeCheck.status===1)assert.match(nodeCheck.stderr,/SyntaxError:/);nodeAccepts=nodeCheck.status===0;}
  try {reference=normalize(parse(source,{sourceType:'module',range:false}));} catch(error) {referenceError=error.message;}
  const expected=referenceError===null;
  if(dialect==='js'&&nodeAccepts!==expected)report.nodeDisagreements.push({name,source,nodeAccepts,referenceAccepts:expected,referenceError});
  const file=join(directory,dialect==='ts'?'source.ts':'source.js');writeFileSync(file,source);
  const entry={name,source,dialect,nodeAccepts,referenceAccepts:expected,referenceError,outputs:{},baseline:{}};
  for(const [backend,binary]of Object.entries(checkers)){const output=run(binary,file);entry.outputs[backend]=output;if((output.status===0)!==expected)report.differences.push({name,backend,expected,actual:output.status===0});}
  for(const [backend,binary]of Object.entries(baseline)){const output=run(binary,file);entry.baseline[backend]=output;if((output.status===0)!==expected)report.baselineDifferences.push({name,backend,expected,actual:output.status===0});}
  if(expected&&entry.outputs.ast.status===0){
   const output=run(checkers.ast,file,['--json']);assert.equal(output.status,0);const actual=normalize(JSON.parse(output.stdout));report.exactAstComparisons++;
   if(!isDeepStrictEqual(actual,reference)){
    report.differences.push({name,backend:'exact-ast',actual,expected:reference});
    if(baseline.ast){const before=run(baseline.ast,file,['--json']);report.baselineAstComparisons.push({name,statusMatches:before.status===output.status,completeOutputMatches:before.stdout===output.stdout&&before.stderr===output.stderr});}
   }
  }
  report.cases.push(entry);
 }
 writeFileSync(reportArg,JSON.stringify(report,null,2)+'\n');
 assert.equal(report.differences.length,0,JSON.stringify(report.differences));
 console.log(`${cases.length} marker/gap probes pass for AST/HIR, ${report.exactAstComparisons} exact AST comparisons, ${report.nodeDisagreements.length} Node/reference disagreements retained`);
}finally{rmSync(directory,{recursive:true,force:true});}
