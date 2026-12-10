// Development-only black-box check: equivalent sets share a scanner within
// each grammar family. Runtime input prevents constant-source folding.
import assert from 'node:assert/strict';
import {mkdirSync,mkdtempSync,readFileSync,writeFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
const compiler=process.env.COIL_COMPILER||'coil';
mkdirSync(resolve('target'),{recursive:true});
const output=mkdtempSync(resolve('target/simd-sharing-'));
const executable=output+'/scanner',prefix=output+'/build';
function run(command,args){
 const result=spawnSync(command,args,{encoding:'utf8',timeout:120000,maxBuffer:16*1024*1024});
 assert.ifError(result.error);assert.equal(result.signal,null);assert.equal(result.status,0,result.stderr+'\n'+result.stdout);
 return result.stdout;
}
const compilerPath=compiler.includes('/')?resolve(compiler):run('which',[compiler]).trim();
run(process.execPath,['tests/parser-generator/profile-compile.mjs',compilerPath,'src/experiments/parser-generator',
 '../../../tests/parser-generator/simd-expansion.coil',executable,prefix,'5000000000','build-release']);
const cases=[['abcdefghijklmnopqrstuvwxyz_0123456789','ends=37,37,0,37,26'],
 ['12345x','ends=6,6,5,6,0'],['!','ends=0,0,0,0,0'],['','ends=0,0,0,0,0']];
for(const[input,expected]of cases)assert.equal(run(executable,[input]).trim(),expected);
const symbols=run('nm',[executable]);
const kernels=symbols.split('\n').filter(line=>/\b[tT] .*byte-run/.test(line));
assert.equal(kernels.length,3,'different interval sets share one loop within a family; independent grammars own their loops');
const report={goals:5,grammarCompilations:2,byteSets:3,nativeKernelCount:kernels.length,kernels,cases,
 binary:executable,sha256:createHash('sha256').update(readFileSync(executable)).digest('hex'),build:prefix+'.json'};
writeFileSync(output+'/results.json',JSON.stringify(report,null,2)+'\n');
console.log(`Five goals, three byte sets, three grammar-owned SIMD kernels: PASS (${output}/results.json)`);
