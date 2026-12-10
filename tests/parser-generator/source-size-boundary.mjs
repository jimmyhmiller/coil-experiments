// Development-only production comparison across the former AST parser split.
// Prefix every fixture with 1 MiB of whitespace, retaining the original syntax
// and extension while forcing the archived checker onto its wide parser path.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync,readdirSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {resolve,join,basename} from 'node:path';
import {tmpdir} from 'node:os';
import {createHash} from 'node:crypto';
const [beforeArg,afterArg,outputArg]=process.argv.slice(2);
assert.ok(beforeArg&&afterArg&&outputArg,'usage: source-size-boundary.mjs BASELINE_CHECK CANDIDATE_CHECK REPORT.json');
const before=resolve(beforeArg),after=resolve(afterArg),prefix=Buffer.alloc(1048576,32);
const hash=value=>createHash('sha256').update(value).digest('hex');
const report={baselineHash:hash(readFileSync(before)),candidateHash:hash(readFileSync(after)),prefixBytes:prefix.length,fullMigrationComplete:false,fixtures:[],differences:[]};
const directory=mkdtempSync(join(tmpdir(),'coil-source-size-'));
function run(executable,file,args){
 const result=spawnSync(executable,[file,...args],{encoding:'utf8',timeout:15000,maxBuffer:64*1024*1024});
 assert.ifError(result.error);assert.equal(result.signal,null);assert.ok(result.status===0||result.status===1);
 return {status:result.status,stdout:result.stdout,stderr:result.stderr};
}
try{
 for(const[root,valid]of[['benchmarks/react-hir-syntax-fixtures',true],['benchmarks/react-hir-invalid-syntax-fixtures',false]]){
  for(const name of readdirSync(root).filter(n=>/\.(js|jsx|ts|tsx)$/.test(n)).sort()){
   const original=readFileSync(join(root,name)),source=Buffer.concat([prefix,original]),file=join(directory,basename(name));
   writeFileSync(file,source);
   const entry={file:join(root,name),valid,bytes:source.length,originalHash:hash(original),sourceHash:hash(source),outputs:[]};
   for(const args of valid?[[],['--json']]:[[]]){
    const expected=run(before,file,args),actual=run(after,file,args);
    assert.equal(expected.status,valid?0:1,`archived acceptance differs after prefixing ${file}`);
    if(JSON.stringify(expected)!==JSON.stringify(actual))report.differences.push({file:entry.file,valid,args,expected,actual});
    entry.outputs.push({args,hash:hash(JSON.stringify(actual))});
   }
   report.fixtures.push(entry);
  }
 }
 writeFileSync(outputArg,JSON.stringify(report,null,2)+'\n');
 console.log(`${report.fixtures.length} fixtures beyond the former 1 MiB AST split; ${report.differences.length} exact differences`);
 if(report.differences.length)process.exitCode=1;
}finally{rmSync(directory,{recursive:true,force:true});}
