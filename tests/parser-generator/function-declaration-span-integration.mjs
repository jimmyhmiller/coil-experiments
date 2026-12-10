// Development-only source-span checks against an independent syntax tree.
import assert from 'node:assert/strict';
import {parse} from '../../benchmarks/typescript-ast-oracle/node_modules/@typescript-eslint/typescript-estree/dist/index.js';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
const [binary,output]=process.argv.slice(2);assert.ok(binary&&output);
const dir=mkdtempSync(join(tmpdir(),'coil-function-spans-'));
const report={binary:resolve(binary),binaryHash:createHash('sha256').update(readFileSync(binary)).digest('hex'),cases:[],failures:[]};
const sources=[];
for(const prefix of ['function','function*','async function','async function*'])
 for(const tail of ['','\n',' /* trailing */\n',' next();'])
  sources.push(`${prefix} named(x=source()) { return x; }${tail}`);
for(const prefix of ['function','function*','async function','async function*'])
 for(const name of ['', ' named']) sources.push(`export default ${prefix}${name}(x) { return x; } // trailing\n`);
sources.push('function typed<T>(x:T):T { return x; }\nnext();',
 'function f(x:number):number;\nfunction f(x:string):string;\nfunction f(x:any):any {return x;}\n',
 'function outer(){ function inner(){ return 1; } return inner(); }\n');
const sort=spans=>spans.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
function declarations(node,out=[]){if(!node||typeof node!=='object')return out;if(['FunctionDeclaration','TSDeclareFunction'].includes(node.type))out.push(node.range);for(const v of Object.values(node)){if(Array.isArray(v))for(const x of v)declarations(x,out);else if(v&&typeof v==='object')declarations(v,out);}return out;}
try{for(const source of sources){
 const expected=sort(declarations(parse(source,{sourceType:'module',range:true}))),file=join(dir,'source.ts');writeFileSync(file,source);
 const r=spawnSync(resolve(binary),[file,'--dump-ir'],{encoding:'utf8',timeout:15000,maxBuffer:8*1024*1024});
 const actual=sort([...r.stdout.matchAll(/^\s+js\.(?:function|async_function|generator_function|async_generator_function)\b[^\n]*loc\((\d+):(\d+)\)/gm)].map(m=>[Number(m[1]),Number(m[2])]));
 const result={source,expected,actual,status:r.status,signal:r.signal,error:r.error?String(r.error):null,stdout:r.stdout,stderr:r.stderr};report.cases.push(result);
 if(r.status!==0||r.signal||r.error||JSON.stringify(actual)!==JSON.stringify(expected))report.failures.push(result);
 }writeFileSync(output,JSON.stringify(report,null,2)+'\n');console.log(`${report.cases.length} independent declaration span cases; ${report.failures.length} failures`);if(report.failures.length)process.exitCode=1;
}finally{rmSync(dir,{recursive:true,force:true});}
