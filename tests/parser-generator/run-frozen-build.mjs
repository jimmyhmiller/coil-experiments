// Development-only build supervisor. Records terminal status and immutable
// input checks so a lost tool session cannot be mistaken for a successful build.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,renameSync,existsSync,openSync,closeSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import {spawn} from 'node:child_process';
const [snapshotArg,compilerArg,entry,outputArg,logArg,statusArg]=process.argv.slice(2);
assert.ok(statusArg,'usage: run-frozen-build.mjs SNAPSHOT COMPILER ENTRY OUTPUT LOG STATUS');
const snapshot=resolve(snapshotArg),compiler=resolve(compilerArg),output=resolve(outputArg),log=resolve(logArg),status=resolve(statusArg);
assert.ok(!existsSync(output),'output already exists');
assert.ok(!existsSync(status),'status already exists');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const manifestBytes=readFileSync(join(snapshot,'snapshot-manifest.json'));
const manifest=JSON.parse(manifestBytes);
const mismatches=()=>Object.entries(manifest).filter(([path,expected])=>hash(readFileSync(join(snapshot,path)))!==expected).map(([path])=>path);
assert.deepEqual(mismatches(),[],'frozen inputs changed');
const compilerHash=hash(readFileSync(compiler)),fd=openSync(log,'wx');
const args=['build',entry,'--meta-opt=0','-O0','-o',output];
const child=spawn(compiler,args,{cwd:snapshot,stdio:['ignore',fd,fd]});
const record={state:'running',fullMigrationComplete:false,snapshot,inputs:Object.keys(manifest).length,snapshotManifestHash:hash(manifestBytes),compiler,compilerHash,args,output,log,supervisorPid:process.pid,childPid:child.pid,startedAt:new Date().toISOString(),performanceMeasured:false};
function save(){writeFileSync(status+'.tmp',JSON.stringify(record,null,2)+'\n');renameSync(status+'.tmp',status);}
save();
child.on('error',error=>{record.spawnError=String(error);});
child.on('close',(code,signal)=>{
 closeSync(fd);Object.assign(record,{state:'terminal',exitCode:code,signal,endedAt:new Date().toISOString(),inputMismatches:mismatches(),compilerUnchanged:hash(readFileSync(compiler))===compilerHash});
 if(existsSync(output))record.outputHash=hash(readFileSync(output));
 record.verifiedSuccess=code===0&&signal===null&&!!record.outputHash&&record.inputMismatches.length===0&&record.compilerUnchanged;
 save();process.exitCode=record.verifiedSuccess?0:1;
});
