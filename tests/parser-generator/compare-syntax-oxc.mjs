import {classifyFrontendOutput} from './frontend-output-status.mjs';
// Repository tooling only. The pinned Oxc benchmark asserts on parser errors;
// retain that assertion and distinguish unexpected exits/timeouts from rejection.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {resolve,join} from 'node:path';
import {tmpdir} from 'node:os';
const [probeArg,oxcArg,reportArg]=process.argv.slice(2);
assert.ok(probeArg&&oxcArg&&reportArg,'usage: compare-syntax-oxc.mjs PROBE.json OXC REPORT.json');
const probe=JSON.parse(readFileSync(probeArg));const binary=resolve(oxcArg);
const report={oxcHash:createHash('sha256').update(readFileSync(binary)).digest('hex'),probe:resolve(probeArg),referenceLabel:probe.referenceLabel||'TypeScript reference',cases:[],pinnedParserDisagreements:[],referenceDisagreements:[],frontendDisagreements:[],frontendRuntimeFailures:[],probeRuntimeFailures:probe.runtimeFailures||[],runtimeFailures:[]};
const dir=mkdtempSync(join(tmpdir(),'coil-import-oxc-'));
try{for(const item of probe.cases){const mode=item.dialect||'ts';assert.ok(['js','ts','tsx'].includes(mode));const file=join(dir,'source.'+mode);writeFileSync(file,item.source);
 const raw=spawnSync(binary,['--ast-only','--source-type',mode,'--file',file],{encoding:'utf8',timeout:3000,maxBuffer:1024*1024});
 const output={status:raw.status,signal:raw.signal,error:raw.error?{code:raw.error.code,message:raw.error.message}:null,stdout:raw.stdout||'',stderr:raw.stderr||''};
 const accepted=!raw.error&&!raw.signal&&raw.status===0;
 const rejected=!raw.error&&(raw.signal==='SIGABRT'||raw.status===101)&&/assertion failed: parsed\.errors\.is_empty\(\)/.test(output.stderr);
 const result={name:item.name,source:item.source,accepted:accepted?true:rejected?false:null,referenceAccepts:item.referenceAccepts,rawReferenceAccepts:item.rawReferenceAccepts??item.referenceAccepts,output};report.cases.push(result);
 if(result.accepted===null){report.runtimeFailures.push(result);continue;}
 if(accepted!==item.referenceAccepts)report.referenceDisagreements.push(result);
 if(item.rawReferenceAccepts!==undefined&&accepted!==item.rawReferenceAccepts)report.pinnedParserDisagreements.push(result);
 for(const[backend,frontend]of Object.entries(item.outputs)){
  const ordinary=classifyFrontendOutput(frontend)!=='execution-failure';
  if(!ordinary){report.frontendRuntimeFailures.push({name:item.name,source:item.source,backend,output:frontend});continue;}
  if((frontend.status===0)!==accepted)report.frontendDisagreements.push({name:item.name,source:item.source,backend,oxcAccepts:accepted,frontendAccepts:frontend.status===0});
 }
}writeFileSync(reportArg,JSON.stringify(report,null,2)+'\n');assert.equal(report.runtimeFailures.length,0,JSON.stringify(report.runtimeFailures));console.log(`${report.cases.length} Oxc probes: ${report.referenceDisagreements.length} ${report.referenceLabel} disagreements (${report.pinnedParserDisagreements.length} raw pinned-parser disagreements), ${report.frontendDisagreements.length} frontend discrepancies, ${report.frontendRuntimeFailures.length} frontend execution failures, ${report.runtimeFailures.length} Oxc runtime failures`);
 if(report.frontendDisagreements.length||report.frontendRuntimeFailures.length||report.probeRuntimeFailures.length)process.exitCode=1;
}finally{rmSync(dir,{recursive:true,force:true});}
