// Repository validation only: exercise the exact timed O3 executable across the
// syntax corpus, comparing its final-tree checksum with the full untimed JSON.
// This supplements complete-tree oracle comparisons; it is not an exact JSON
// comparison and does not contribute performance samples.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {classifyFrontendOutput} from './frontend-output-status.mjs';
const [referenceArg,optimizedArg,reportArg]=process.argv.slice(2);
assert.ok(referenceArg&&optimizedArg&&reportArg,'usage: compare-optimized-ast.mjs AST_CHECK TIMED_O3_EXECUTABLE REPORT.json');
const reference=resolve(referenceArg),optimized=resolve(optimizedArg);
const hash=value=>createHash('sha256').update(value).digest('hex');
const report={referenceHash:hash(readFileSync(reference)),optimizedHash:hash(readFileSync(optimized)),
 comparison:'O3 final-tree FNV-1a checksum, JSON byte length and node count against complete untimed JSON; not exact JSON equality',
 fixtures:[],differences:[],runtimeFailures:[]};
const run=(exe,args)=>{
 const raw=spawnSync(exe,args,{encoding:'utf8',timeout:15000,maxBuffer:64*1024*1024});
 return {status:raw.status,signal:raw.signal,error:raw.error?{code:raw.error.code,message:raw.error.message}:null,stdout:raw.stdout||'',stderr:raw.stderr||''};
};
for(const[directory,valid]of[['benchmarks/react-hir-syntax-fixtures',true],['benchmarks/react-hir-invalid-syntax-fixtures',false]]){
 for(const name of readdirSync(directory).filter(n=>/\.(js|jsx|ts|tsx)$/.test(n)).sort()){
  const file=resolve(directory,name),checked=run(reference,[file]),actual=run(optimized,[file]);
  const entry={file:`${directory}/${name}`,valid,sourceHash:hash(readFileSync(file)),reference:checked,optimized:actual};
  report.fixtures.push(entry);
  if(classifyFrontendOutput(checked)!==(valid?'accepted':'rejected')){
   report.runtimeFailures.push({file:entry.file,backend:'reference',output:checked});continue;
  }
  if(actual.error||actual.signal||actual.stderr||actual.status!==(valid?0:1)){
   report.runtimeFailures.push({file:entry.file,backend:'optimized',output:actual});continue;
  }
  if(!valid){
   const expected=checked.stdout.match(/^parse error=(\d+) offset=(\d+)\n$/);
   const observed=actual.stdout.match(/^parse failed error=(\d+) offset=(\d+)$/m);
   if(!expected||!observed||expected[1]!==observed[1]||expected[2]!==observed[2])report.differences.push({file:entry.file,expected:checked,actual});
   continue;
  }
  const json=run(reference,[file,'--json']);
  if(classifyFrontendOutput(json)!=='accepted'){
   report.runtimeFailures.push({file:entry.file,backend:'reference-json',output:json});continue;
  }
  const bytes=Buffer.from(json.stdout.trimEnd()),nodeCount=checked.stdout.match(/^ok nodes=(\d+) bytes=(\d+)\n$/);
  assert.ok(nodeCount,`unexpected checker protocol for ${entry.file}`);
  let treeHash=2166136261;for(const byte of bytes)treeHash=Math.imul(treeHash^byte,16777619)>>>0;
  const observed=actual.stdout.match(/size=(\d+) rounds=(\d+) ns=\d+ checksum=(\d+) json-bytes=(\d+) tree-hash=(\d+)/);
  const expected={size:Number(nodeCount[2]),rounds:1000,checksum:String(BigInt(nodeCount[1])*1000n),jsonBytes:bytes.length,treeHash};
  entry.expected=expected;entry.referenceJsonHash=hash(bytes);
  if(!observed||Number(observed[1])!==expected.size||Number(observed[2])!==expected.rounds||observed[3]!==expected.checksum||Number(observed[4])!==expected.jsonBytes||Number(observed[5])!==expected.treeHash)
   report.differences.push({file:entry.file,expected,actual});
 }
}
writeFileSync(reportArg,JSON.stringify(report,null,2)+'\n');
console.log(`${report.fixtures.length} optimized AST corpus checks; ${report.differences.length} checksum/diagnostic differences; ${report.runtimeFailures.length} execution/classification failures`);
if(report.differences.length||report.runtimeFailures.length)process.exitCode=1;
