// Repository-development profiler; not used by the parser or compiler runtime.
import assert from 'node:assert/strict';
import {spawn,spawnSync} from 'node:child_process';
import {readFileSync,writeFileSync,openSync,closeSync,existsSync,readdirSync} from 'node:fs';
import {resolve,join,dirname,relative} from 'node:path';
import {createHash} from 'node:crypto';
const [compilerArg,cwdArg,entry,outputArg,prefixArg,capArg='12000000000',verb='build',...extraArgs]=process.argv.slice(2);
assert.ok(prefixArg,'usage: profile-compile.mjs COMPILER CWD ENTRY OUTPUT PREFIX [CAP_BYTES] [build|build-release|test|emit-ir|expand]');
const compiler=resolve(compilerArg),cwd=resolve(cwdArg),output=resolve(outputArg),prefix=resolve(prefixArg),cap=Number(capArg);
const sourceManifest=resolve(process.env.PARSER_PROFILE_SOURCE_MANIFEST??join(cwd,'candidate-manifest.json'));
const sourceManifestHash=existsSync(sourceManifest)?createHash('sha256').update(readFileSync(sourceManifest)).digest('hex'):null;
if(process.env.PARSER_PROFILE_SOURCE_MANIFEST){
 for(const[file,expected]of Object.entries(JSON.parse(readFileSync(sourceManifest,'utf8'))))
  assert.equal(createHash('sha256').update(readFileSync(join(cwd,file))).digest('hex'),expected,`source changed: ${file}`);
}
const stdlib=resolve(dirname(compiler),'../lib/coil'),stdlibDigest=createHash('sha256');
function hashLibrary(dir){for(const item of readdirSync(dir,{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name))){const file=join(dir,item.name);if(item.isDirectory())hashLibrary(file);else if(/\.(coil|toml)$/.test(item.name))stdlibDigest.update(relative(stdlib,file)+'\0').update(readFileSync(file)).update('\0');}}
if(existsSync(stdlib))hashLibrary(stdlib);
const stdlibHash=existsSync(stdlib)?stdlibDigest.digest('hex'):null;
const compilationEnvironment=Object.fromEntries(['COIL_META_INTERP','COIL_META_JIT','COIL_META_ARENA','COIL_META_CACHE','COIL_MTRACE','COIL_TRACE','COIL_TRACE_MACROS'].map(key=>[key,process.env[key]??null]));
assert.ok(!existsSync(prefix+'.json')&&!existsSync(output),'measurement must use fresh paths');
assert.ok(['build','build-release','test','emit-ir','expand'].includes(verb),'operation must be build, build-release, test, emit-ir or expand');
const out=openSync(verb==='emit-ir'||verb==='expand'?output:prefix+'.stdout.log','wx'),err=openSync(prefix+'.trace.log','wx');
const operationArgs=verb==='expand'?[]:verb==='emit-ir'?['--release','-O3']:verb==='build-release'?['--release','-O3','-o',output]:['-O0',...(verb==='build'?['-o',output]:['--jobs','1'])];
const args=['-l',compiler,verb==='build-release'?'build':verb,entry,'--meta-opt=0',...operationArgs,...extraArgs];
const child=spawn('/usr/bin/time',args,{cwd,detached:true,env:{...process.env},stdio:['ignore',out,err]});
const record={state:'running',compiler,compilerHash:createHash('sha256').update(readFileSync(compiler)).digest('hex'),stdlib,stdlibHash,sourceManifest,sourceManifestHash,compilationEnvironment,cwd,entry,output,args,capBytes:cap,pid:child.pid,startedAt:new Date().toISOString(),samples:[],peakTreeRssBytes:0,peakProcessRssBytes:0};
function save(){writeFileSync(prefix+'.json',JSON.stringify(record,null,2)+'\n');}
save();let stopping=false;
const interval=setInterval(()=>{
 const ps=spawnSync('ps',['-axo','pid=,ppid=,rss='],{encoding:'utf8'});
 if(ps.status!==0)return;
 const rows=ps.stdout.trim().split('\n').map(s=>s.trim().split(/\s+/).map(Number));
 const ids=new Set([child.pid]);let changed=true;
 while(changed){changed=false;for(const[pid,ppid]of rows)if(ids.has(ppid)&&!ids.has(pid)){ids.add(pid);changed=true;}}
 const live=rows.filter(([pid])=>ids.has(pid)),tree=live.reduce((n,r)=>n+r[2]*1024,0),largest=Math.max(0,...live.map(r=>r[2]*1024));
 record.peakTreeRssBytes=Math.max(record.peakTreeRssBytes,tree);record.peakProcessRssBytes=Math.max(record.peakProcessRssBytes,largest);
 record.samples.push({elapsedMs:Date.now()-Date.parse(record.startedAt),treeRssBytes:tree,largestRssBytes:largest});
 save();
 if(tree>cap&&!stopping){stopping=true;record.memoryCapExceeded=true;record.memoryCapSource="sampled-tree-rss";save();process.kill(-child.pid,'SIGTERM');}
},1000);
child.on('error',error=>{record.spawnError=String(error);});
child.on('close',(code,signal)=>{clearInterval(interval);closeSync(out);closeSync(err);Object.assign(record,{state:'terminal',exitCode:code,signal,endedAt:new Date().toISOString()});const trace=readFileSync(prefix+'.trace.log','utf8'),peak=trace.match(/^\s*(\d+)\s+maximum resident set size\s*$/m);if(peak){record.timeMaxRssBytes=Number(peak[1]);if(record.timeMaxRssBytes>cap){record.memoryCapExceeded=true;record.memoryCapSource??="exact-process-peak";}}if(existsSync(output))record.outputHash=createHash('sha256').update(readFileSync(output)).digest('hex');save();process.exitCode=code===0&&signal===null&&!record.memoryCapExceeded?0:1;});
