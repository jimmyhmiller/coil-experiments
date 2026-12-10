// Development-only complete module-batched suite runner. All discovered modules
// execute serially; failed modules remain in the report and cause exit 1.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync,openSync,closeSync,existsSync,readdirSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
const [compilerArg,listArg,outputArg]=process.argv.slice(2);
assert.ok(compilerArg&&listArg&&outputArg,'usage: run-linux-module-tests.mjs COMPILER MODULE_LIST OUTPUT_DIR (cwd: package directory)');
const compiler=resolve(compilerArg),output=resolve(outputArg);
const modules=readFileSync(listArg,'utf8').split('\n').map(x=>x.trim()).filter(x=>/^\.\/[a-z0-9_]+_test\.coil$/.test(x));
assert.ok(modules.length);assert.equal(new Set(modules).size,modules.length);
const sourceModules=readdirSync(process.cwd()).filter(x=>x.endsWith("_test.coil")).map(x=>"./"+x).sort();
assert.deepEqual([...modules].sort(),sourceModules,"discovered suite must cover every test module");
mkdirSync(output,{recursive:true});
const hash=p=>createHash('sha256').update(readFileSync(p)).digest('hex');
const report={compilerHash:hash(compiler),workingDirectory:process.cwd(),discoveredModules:modules.length,modules:[],status:'running',fullMigrationComplete:false};
const reportPath=join(output,'results.json');const save=()=>writeFileSync(reportPath,JSON.stringify(report,null,2)+'\n');save();
for(const[fileIndex,file]of modules.entries()){
 assert.ok(existsSync(file));const log=join(output,file.slice(2)+'.log'),fd=openSync(log,'w');
 const started=Date.now();const args=[compiler,'test',file,'--jobs','1'];
 const exit=await new Promise((resolveExit,reject)=>{const child=spawn('/usr/bin/time',['-v',...args],{stdio:['ignore',fd,fd],env:process.env});child.on('error',reject);child.on('exit',(code,signal)=>resolveExit({code,signal}));});closeSync(fd);
 const text=readFileSync(log,'utf8');const counts=[...text.matchAll(/test result: (?:ok|FAILED)\. (\d+) passed; (\d+) failed/g)];const last=counts.at(-1);
 const expectedDeclarations=[...readFileSync(file,"utf8").matchAll(/^\(deftest\s+/gm)].length;
 const entry={file,expectedDeclarations,sourceHash:hash(file),elapsedMs:Date.now()-started,...exit,passed:last?Number(last[1]):null,failed:last?Number(last[2]):null,maxRssKiB:Number(text.match(/Maximum resident set size \(kbytes\): (\d+)/)?.[1]||0),log};
 report.modules.push(entry);save();process.stdout.write(`${fileIndex+1}/${modules.length} ${file}: exit=${exit.code} passed=${entry.passed} failed=${entry.failed} max-rss-kib=${entry.maxRssKiB}\n`);
}
report.status=report.modules.every(x=>x.code===0&&!x.signal&&x.failed===0&&x.passed!==null&&x.passed===x.expectedDeclarations)?'passed':'failed';report.totalPassed=report.modules.reduce((n,x)=>n+(x.passed||0),0);report.totalFailed=report.modules.reduce((n,x)=>n+(x.failed||0),0);save();if(report.status!=='passed')process.exitCode=1;
