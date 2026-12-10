// Candidate-only fixture classification, with no baseline or syntax-error masking.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {classifyFrontendOutput} from './frontend-output-status.mjs';
const [astArg,hirArg,output]=process.argv.slice(2);assert.ok(astArg&&hirArg&&output,'usage: check-frontend-corpus.mjs AST HIR REPORT.json');
const hash=x=>createHash('sha256').update(x).digest('hex');
const binaries={ast:resolve(astArg),hir:resolve(hirArg)};
const report={binaries:Object.fromEntries(Object.entries(binaries).map(([k,v])=>[k,{path:v,sha256:hash(readFileSync(v))}])),cases:[],failures:[]};
for(const [directory,valid]of [['benchmarks/react-hir-syntax-fixtures',true],['benchmarks/react-hir-invalid-syntax-fixtures',false]])
 for(const name of readdirSync(directory).filter(n=>/\.(js|jsx|ts|tsx)$/.test(n)).sort()){
  const file=resolve(directory,name),outputs={};
  for(const [backend,binary]of Object.entries(binaries)){
   const raw=spawnSync(binary,[file,...(valid?[backend==='ast'?'--json':'--dump-ir']:[])],{encoding:'utf8',timeout:15000,maxBuffer:64*1024*1024});
   const result={status:raw.status,signal:raw.signal,error:raw.error?String(raw.error):null,stdout:raw.stdout,stderr:raw.stderr};
   let classification=classifyFrontendOutput(result);
   if(classification==='accepted'&&backend==='ast'&&valid){try{JSON.parse(raw.stdout);}catch{classification='execution-failure';}}
   outputs[backend]={classification,status:raw.status,stdoutHash:hash(raw.stdout||''),stderr:raw.stderr};
   if(classification!==(valid?'accepted':'rejected'))report.failures.push({file,backend,valid,classification,result});
  }
  report.cases.push({file,valid,sourceHash:hash(readFileSync(file)),outputs});
 }
writeFileSync(output,JSON.stringify(report,null,2)+'\n');console.log(`${report.cases.length} AST/HIR corpus classifications; ${report.failures.length} failures (resource/verifier/abnormal failures are never syntax rejection)`);
if(report.failures.length)process.exitCode=1;
