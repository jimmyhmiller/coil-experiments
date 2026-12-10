// Development-only check: leading whitespace changes source coordinates but
// must preserve complete ASTs and rejection codes. No fixture is skipped.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync,readdirSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
const [binaryArg,reportArg]=process.argv.slice(2);assert.ok(binaryArg&&reportArg);
const binary=resolve(binaryArg),padding=Buffer.alloc(1048576,32),dir=mkdtempSync(join(tmpdir(),'coil-size-invariance-'));
const hash=x=>createHash('sha256').update(x).digest('hex');
const report={fullMigrationComplete:false,binaryHash:hash(readFileSync(binary)),prefixBytes:padding.length,fixtures:[],differences:[]};
const run=(file,args)=>{
 const r=spawnSync(binary,[file,...args],{encoding:'utf8',timeout:15000,maxBuffer:64*1024*1024});
 assert.ifError(r.error);assert.equal(r.signal,null);assert.ok(r.status===0||r.status===1);
 return{status:r.status,stdout:r.stdout,stderr:r.stderr};
};
try{
 for(const[root,valid]of[['benchmarks/react-hir-syntax-fixtures',true],['benchmarks/react-hir-invalid-syntax-fixtures',false]]){
  for(const name of readdirSync(root).filter(x=>/\.(js|jsx|ts|tsx)$/.test(x)).sort()){
   const file=join(root,name),source=readFileSync(file),padded=join(dir,name);writeFileSync(padded,Buffer.concat([padding,source]));
   const original=run(file,valid?['--json']:[]),shifted=run(padded,valid?['--json']:[]);
   const entry={file,valid,sourceHash:hash(source),original,shifted};report.fixtures.push(entry);
   let same=original.status===(valid?0:1)&&shifted.status===original.status&&original.stderr===shifted.stderr;
   if(same&&valid)same=isDeepStrictEqual(JSON.parse(original.stdout),JSON.parse(shifted.stdout));
   else if(same){const a=original.stdout.match(/^parse error=(\d+) offset=(\d+)\n$/),b=shifted.stdout.match(/^parse error=(\d+) offset=(\d+)\n$/);same=!!a&&!!b&&a[1]===b[1]&&Number(b[2])===Number(a[2])+padding.length;}
   if(!same)report.differences.push(entry);
  }
 }
 writeFileSync(reportArg,JSON.stringify(report,null,2)+'\n');console.log(`${report.fixtures.length} source-size invariance checks; ${report.differences.length} differences`);
 if(report.differences.length)process.exitCode=1;
}finally{rmSync(dir,{recursive:true,force:true});}
