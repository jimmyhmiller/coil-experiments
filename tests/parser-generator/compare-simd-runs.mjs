// Development-only scan benchmark; these results do not measure Oxc parity.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
const [scalar,vector,output]=process.argv.slice(2);
assert.ok(output,'usage: compare-simd-runs.mjs SCALAR VECTOR OUTPUT.json');
const hash=file=>createHash('sha256').update(readFileSync(file)).digest('hex');
const report={state:'running',binaries:{scalar:{path:scalar,hash:hash(scalar)},vector:{path:vector,hash:hash(vector)}},cases:[]};
const save=()=>writeFileSync(output,JSON.stringify(report,null,2)+'\n');
const median=xs=>[...xs].sort((a,b)=>a-b)[Math.floor(xs.length/2)];
try{
 for(const kind of [0,1])for(const size of [1,2,4,8,16,32,128,1024]){
  const item={kind,size,nanoseconds:{scalar:[],vector:[]},raw:[]};report.cases.push(item);save();
  for(let sample=0;sample<7;sample++)for(const who of sample%2?['vector','scalar']:['scalar','vector']){
   const r=spawnSync(who==='scalar'?scalar:vector,[String(kind),String(size)],{encoding:'utf8',timeout:30000});
   assert.ifError(r.error);assert.equal(r.status,0,r.stderr);assert.equal(r.signal,null);
   const m=r.stdout.match(/kind=(\d+) size=(\d+) rounds=(\d+) ns=(\d+) checksum=(\d+)/);assert.ok(m,r.stdout);
   assert.equal(Number(m[1]),kind);assert.equal(Number(m[2]),size);assert.equal(BigInt(m[5]),BigInt(m[3])*BigInt(size));
   item.nanoseconds[who].push(Number(m[4]));item.raw.push({sample,who,stdout:r.stdout});save();
  }
  item.speedup=median(item.nanoseconds.scalar)/median(item.nanoseconds.vector);save();
  console.log(`class ${kind}, length ${size}: ${item.speedup.toFixed(3)}x scalar`);
 }
 report.state='terminal';save();
}catch(error){report.state='failed';report.error=String(error);save();throw error;}
