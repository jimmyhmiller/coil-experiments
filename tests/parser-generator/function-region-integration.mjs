// Development-only check that default initializer calls belong to function regions.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,rmSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
const [binary,output]=process.argv.slice(2);assert.ok(binary&&output);
const dir=mkdtempSync(join(tmpdir(),'coil-function-region-'));
const report={binary:resolve(binary),binaryHash:createHash('sha256').update(readFileSync(binary)).digest('hex'),cases:[],failures:[]};
try{
 for(const form of ['expression','declaration'])
 for(const prefix of ['function','function*','async function','async function*'])
  for(const name of (form==='expression'?['', ' named']:[' named']))
   for(const initializer of ['sideEffect()','sideEffect() || fallback()','condition ? sideEffect() : fallback()']){
    const callable=`${prefix}${name}(x = ${initializer}) { return x; }`;
    const source=(form==='expression'?`const f = ${callable};` : callable)+' outer();';
    const file=join(dir,'source.ts');writeFileSync(file,source);
    const raw=spawnSync(resolve(binary),[file,'--dump-ir'],{encoding:'utf8',timeout:15000,maxBuffer:8*1024*1024});
    const result={source,status:raw.status,signal:raw.signal,error:raw.error?String(raw.error):null,stdout:raw.stdout,stderr:raw.stderr,callRegions:[]};
    if(raw.status!==0||raw.signal||raw.error)report.failures.push(result);
    else{
     let region=null;
     for(const line of raw.stdout.split('\n')){
      const start=line.match(/^region (\d+) /);if(start)region=Number(start[1]);
      if(line==='}')region=null;
      if(/ = js\.call /.test(line))result.callRegions.push(region);
     }
     // Region zero contains only outer(); all initializer calls belong to a function.
     if(result.callRegions.length!==(initializer==='sideEffect()'?2:3)||result.callRegions.filter(r=>r===0).length!==1||result.callRegions.some(r=>r===null))report.failures.push(result);
    }
    report.cases.push(result);
   }
 writeFileSync(output,JSON.stringify(report,null,2)+'\n');
 console.log(`${report.cases.length} function default-initializer region cases; ${report.failures.length} failures`);
 if(report.failures.length)process.exitCode=1;
}finally{rmSync(dir,{recursive:true,force:true});}
