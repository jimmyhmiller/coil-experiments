// Development-only serial test runner. Each file has an independently bounded
// compiler process and a terminal measurement; no aggregate parser compilation.
import assert from 'node:assert/strict';
import {readdirSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {spawn} from 'node:child_process';
import {resolve,join,basename,relative} from 'node:path';
const [compilerArg,outputArg,...requested]=process.argv.slice(2);
assert.ok(outputArg,'usage: run-tests.mjs COMPILER OUTPUT_DIRECTORY [FILE ...]');
const compiler=resolve(compilerArg),out=resolve(outputArg);
// Use this package's manifest. The workspace root links application libraries
// (including SDL), whose startup hooks have no place in parser unit tests.
const packageRoot=resolve('src/experiments/parser-generator');
const cap=Number(process.env.PARSER_TEST_MEMORY_CAP_BYTES ?? '6000000000');
assert.ok(Number.isFinite(cap) && cap>0,'memory cap must be a positive byte count');
mkdirSync(out,{recursive:true});
function testFiles(dir){
 return readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name)).flatMap(item=>{
  if(item.name.startsWith('.')||['target','build'].includes(item.name))return [];
  const file=join(dir,item.name);
  return item.isDirectory()?testFiles(file):item.isFile()&&item.name.endsWith('_test.coil')?[file]:[];
 });
}
const files=requested.length?requested:testFiles('src/experiments/parser-generator');
const report={compiler,serial:true,files:[],testsPassed:0,failures:0,peakCompilerRssBytes:0};
for(const [index,file] of files.entries()){
 const prefix=join(out,String(index+1).padStart(2,'0')+'-'+basename(file,'.coil'));
 const child=spawn(process.execPath,['tests/parser-generator/profile-compile.mjs',compiler,packageRoot,relative(packageRoot,resolve(file)),prefix+'-unused',prefix,String(cap),'test','--debug-checks','--sanitize=address'],{stdio:'inherit'});
 const code=await new Promise((resolve,reject)=>{child.once('error',reject);child.once('close',resolve);});
 const measurement=JSON.parse(readFileSync(prefix+'.json','utf8'));
 const stdout=readFileSync(prefix+'.stdout.log','utf8'),match=stdout.match(/test result: ok\. (\d+) passed; 0 failed/);
 const passed=code===0&&!!match;
 report.files.push({file,passed,testsPassed:match?Number(match[1]):0,measurement:prefix+'.json'});
 report.testsPassed+=match?Number(match[1]):0;report.failures+=passed?0:1;
 report.peakCompilerRssBytes=Math.max(report.peakCompilerRssBytes,measurement.timeMaxRssBytes??measurement.peakProcessRssBytes);
 writeFileSync(join(out,'report.json'),JSON.stringify(report,null,2)+'\n');
 console.log(`${passed?'ok':'FAIL'} ${file}: ${match?.[1]??0} tests`);
 if(!passed){console.log(readFileSync(prefix+'.trace.log','utf8').slice(-12000));process.exitCode=1;break;}
}
console.log(`${report.testsPassed} tests passed; ${report.failures} file failures; peak compiler ${(report.peakCompilerRssBytes/1e9).toFixed(3)} GB`);
