// Development-only A/B comparison of generated parsers and the pinned Oxc build.
// Reuses the canonical full-AST workload and validates every timed tree.
import assert from 'node:assert/strict';
import {readFileSync, writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const [prefixArg, checkerArg, oxcArg, referenceArg, fixturesArg, baselineBuildArg, candidateBuildArg] = process.argv.slice(2);
assert.ok(candidateBuildArg, 'usage: compare-generated-code.mjs PREFIX CHECKER OXC PINNED_RESULTS FIXTURE_DIRECTORY BASELINE_BUILD CANDIDATE_BUILD');
const prefix=resolve(prefixArg), checker=resolve(checkerArg), oxc=resolve(oxcArg);
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const reference=JSON.parse(readFileSync(referenceArg));
assert.equal(hash(readFileSync(oxc)),reference.oxcBinaryHash,'Oxc binary differs from the pinned generic CPU release build');
assert.equal(reference.cpuTarget,'generic');
const binaries={baseline:prefix+'-baseline-bin',candidate:prefix+'-candidate-bin',oxc};
const builds=Object.fromEntries([['baseline',baselineBuildArg],['candidate',candidateBuildArg]].map(([name,path])=>{
 const record=JSON.parse(readFileSync(path));assert.equal(record.state,'terminal');assert.equal(record.exitCode,0);assert.ok(!record.memoryCapExceeded);
 assert.equal(hash(readFileSync(record.compiler)),record.compilerHash,'compiler changed since build');
 assert.equal(hash(readFileSync(record.output)),record.outputHash,'exported LLVM changed since build');
 return [name,{path:resolve(path),sha256:hash(readFileSync(path)),compilerHash:record.compilerHash,stdlibHash:record.stdlibHash,args:record.args,environment:record.compilationEnvironment}];
}));
for(const key of ['compilerHash','stdlibHash','args','environment'])assert.deepEqual(builds.baseline[key],builds.candidate[key],'A/B toolchain differs: '+key);
const manifests={};
for(const variant of ['baseline','candidate']){
 const root=prefix+'-'+variant+'-source';
 const manifest=JSON.parse(readFileSync(root+'/candidate-manifest.json'));
 for(const [file,expected] of Object.entries(manifest))assert.equal(hash(readFileSync(root+'/'+file)),expected,'frozen source changed: '+file);
 manifests[variant]=manifest;
}
const files=[...new Set([...Object.keys(manifests.baseline),...Object.keys(manifests.candidate)])].sort();
const changed=files.filter(file=>manifests.baseline[file]!==manifests.candidate[file]);
// The frontend change only wires two goals through the shared-family API;
// grammar data modules and all recognition/AST workloads remain immutable.
const allowed=new Set(['src/experiments/parser-generator/generator.coil','src/experiments/parser-generator/byte_simd.coil','src/experiments/parser-generator/tokenizer.coil','src/experiments/react-hir-frontend/identifier_lexer.coil']);
assert.ok(changed.includes('src/experiments/parser-generator/generator.coil'),'generic generator must differ');
assert.ok(changed.every(file=>allowed.has(file)),'A/B sources may differ only in generic generation and shared goal wiring');
assert.ok(Object.keys(manifests.baseline).every(file=>file in manifests.candidate),'candidate may not remove source files');
const report={state:'running',minimumSpeedup:1.5,cpuTarget:'generic',rounds:1000,warmups:20,samples:7,
 reference:resolve(referenceArg),sourceManifests:manifests,changedFiles:changed,builds,
 binaries:Object.fromEntries(Object.entries(binaries).map(([name,path])=>[name,{path,sha256:hash(readFileSync(path))}])),
 checker:{path:checker,sha256:hash(readFileSync(checker))},cases:[]};
const save=()=>writeFileSync(prefix+'-results.json',JSON.stringify(report,null,2)+'\n');
save();
function run(binary,args){
 const r=spawnSync(binary,args,{encoding:'utf8',timeout:30000,maxBuffer:256*1024*1024});
 assert.ifError(r.error);assert.equal(r.signal,null);assert.equal(r.status,0,r.stderr+'\n'+r.stdout);
 return r.stdout;
}
const orders=[['baseline','candidate','oxc'],['oxc','candidate','baseline'],
 ['candidate','oxc','baseline'],['baseline','oxc','candidate'],
 ['oxc','baseline','candidate'],['candidate','baseline','oxc'],['baseline','candidate','oxc']];
try{
 for(const fixture of reference.cases){
  const file=resolve(fixturesArg,'fixture.'+fixture.mode), source=readFileSync(file);
  assert.equal(hash(source),fixture.sha256,'canonical fixture changed');assert.equal(source.length,fixture.bytes);
  const checked=run(checker,[file]).match(/ok nodes=(\d+) bytes=(\d+)/);assert.ok(checked);
  assert.equal(Number(checked[2]),source.length);
  const json=Buffer.from(run(checker,[file,'--json']).trimEnd());let treeHash=2166136261;
  for(const byte of json)treeHash=Math.imul(treeHash^byte,16777619)>>>0;
  const item={mode:fixture.mode,bytes:source.length,sha256:fixture.sha256,
   expectedChecksum:(BigInt(checked[1])*1000n).toString(),expectedTreeHash:treeHash,expectedJsonBytes:json.length,
   nanoseconds:{baseline:[],candidate:[],oxc:[]},raw:[]};
  report.cases.push(item);save();
  for(const [sample,order] of orders.entries())for(const who of order){
   const stdout=run(binaries[who],who==='oxc'?['--ast-only','--source-type',fixture.mode,'--file',file]:[file]);
   const timing=stdout.match(/size=(\d+) rounds=(\d+) ns=(\d+)/);assert.ok(timing,stdout);
   assert.equal(Number(timing[1]),source.length);assert.equal(Number(timing[2]),1000);
   if(who!=='oxc'){
    assert.equal(stdout.match(/checksum=(\d+)/)?.[1],item.expectedChecksum);
    assert.equal(Number(stdout.match(/json-bytes=(\d+)/)?.[1]),json.length);
    assert.equal(Number(stdout.match(/tree-hash=(\d+)/)?.[1]),treeHash);
   }
   item.nanoseconds[who].push(Number(timing[3]));item.raw.push({sample,who,stdout});save();
  }
  const median=values=>[...values].sort((a,b)=>a-b)[Math.floor(values.length/2)];
  item.GBps=Object.fromEntries(Object.entries(item.nanoseconds).map(([who,values])=>[who,source.length*1000/median(values)]));
  item.candidateOverBaseline=item.GBps.candidate/item.GBps.baseline;
  item.candidateOverOxc=item.GBps.candidate/item.GBps.oxc;save();
  console.log(`${item.mode}: baseline ${item.GBps.baseline.toFixed(4)}, candidate ${item.GBps.candidate.toFixed(4)}, Oxc ${item.GBps.oxc.toFixed(4)} GB/s; generator ${item.candidateOverBaseline.toFixed(3)}x; Oxc ${item.candidateOverOxc.toFixed(3)}x`);
 }
 report.state='terminal';report.targetPassed=report.cases.every(item=>item.candidateOverOxc>=report.minimumSpeedup);save();
 console.log(`Unchanged 1.50x Oxc target: ${report.targetPassed?'PASS':'FAIL'}`);
 if(!report.targetPassed)process.exitCode=1;
}catch(error){report.state='failed';report.error=String(error);save();throw error;}
