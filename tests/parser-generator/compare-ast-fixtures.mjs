// Repository validation only: compare complete native AST output and invalid
// diagnostics. Preserve every difference rather than stopping at the first one.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve } from 'node:path';
const [beforeArg, afterArg, outputArg] = process.argv.slice(2);
assert.ok(beforeArg && afterArg && outputArg,
 'usage: compare-ast-fixtures.mjs BASELINE_CHECK CANDIDATE_CHECK OUTPUT.json');
const before=resolve(beforeArg), after=resolve(afterArg);
const hash=x=>createHash('sha256').update(x).digest('hex');
const report={baselineHash:hash(readFileSync(before)),candidateHash:hash(readFileSync(after)),fixtures:[],differences:[],baselineClassificationDifferences:[],candidateClassificationDifferences:[]};
function run(executable,file,args){
 const result=spawnSync(executable,[file,...args],{encoding:'utf8',timeout:15000,maxBuffer:64*1024*1024});
 assert.ifError(result.error);assert.equal(result.signal,null);
 assert.ok(result.status===0||result.status===1,`unexpected exit ${result.status}: ${file}`);
 return {status:result.status,stdout:result.stdout,stderr:result.stderr};
}
for(const[directory,valid]of[['benchmarks/react-hir-syntax-fixtures',true],['benchmarks/react-hir-invalid-syntax-fixtures',false]]){
 for(const name of readdirSync(directory).filter(n=>/\.(js|jsx|ts|tsx)$/.test(n)).sort()){
  const file=resolve(directory,name),modes=valid?[[],['--json']]:[[]],outputs=[];
  for(const args of modes){
   const expected=run(before,file,args),actual=run(after,file,args);
   if(args.length===0){
    if(expected.status!==(valid?0:1))report.baselineClassificationDifferences.push({file,valid,status:expected.status});
    if(actual.status!==(valid?0:1))report.candidateClassificationDifferences.push({file,valid,status:actual.status});
   }
   if(JSON.stringify(actual)!==JSON.stringify(expected))report.differences.push({file:`${directory}/${name}`,valid,args,expected,actual});
   outputs.push({args,hash:hash(JSON.stringify(actual))});
  }
  report.fixtures.push({file:`${directory}/${name}`,valid,sourceHash:hash(readFileSync(file)),outputs});
 }
}
writeFileSync(outputArg,JSON.stringify(report,null,2)+'\n');
console.log(`${report.fixtures.length} AST fixtures/invalid diagnostics compared; ${report.differences.length} exact differences`);
console.log(`${report.baselineClassificationDifferences.length} baseline and ${report.candidateClassificationDifferences.length} candidate fixture-classification disagreements retained`);
for(const difference of report.differences)console.log(JSON.stringify(difference));
if(report.differences.length||report.baselineClassificationDifferences.length||report.candidateClassificationDifferences.length)process.exitCode=1;
