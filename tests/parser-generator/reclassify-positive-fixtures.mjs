// Development tooling only. Reclassify explicit fixtures only after two
// independent syntax checks and complete candidate/reference AST equality.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync,existsSync,renameSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {resolve,join,basename} from 'node:path';
const [astArg,oxcArg,reportArg,...names]=process.argv.slice(2);
assert.ok(astArg&&oxcArg&&reportArg&&names.length,
 'usage: reclassify-positive-fixtures.mjs AST_CHECK OXC REPORT.json FIXTURE_BASENAME...');
assert.equal(new Set(names).size,names.length);
const require=createRequire(new URL('../../benchmarks/typescript-ast-oracle/package.json',import.meta.url));
assert.equal(require('typescript').version,'6.0.3');
assert.equal(require('@typescript-eslint/typescript-estree/package.json').version,'8.71.2');
const {parse}=require('@typescript-eslint/typescript-estree');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const ast=resolve(astArg),oxc=resolve(oxcArg);
const report={fullMigrationComplete:false,astHash:hash(readFileSync(ast)),oxcHash:hash(readFileSync(oxc)),
 status:'checking',fixtures:[],moves:[]};
const save=()=>writeFileSync(reportArg,JSON.stringify(report,null,2)+'\n');
const normalize=value=>{
 if(typeof value==='bigint'||typeof value==='number'&&!Number.isFinite(value)||value instanceof RegExp)return null;
 if(Array.isArray(value))return value.map(normalize);
 if(value&&typeof value==='object')return Object.fromEntries(Object.keys(value).sort().filter(k=>value[k]!==undefined).map(k=>[k,normalize(value[k])]));
 return value;
};
const run=(binary,args)=>{
 const r=spawnSync(binary,args,{encoding:'utf8',timeout:15000,maxBuffer:16*1024*1024});
 return {status:r.status,signal:r.signal,error:r.error?{code:r.error.code,message:r.error.message}:null,stdout:r.stdout||'',stderr:r.stderr||''};
};
save();
try{
 for(const name of names){
  assert.equal(basename(name),name);assert.match(name,/\.(ts|tsx|js|jsx)$/);
  const from=join('benchmarks/react-hir-invalid-syntax-fixtures',name),to=join('benchmarks/react-hir-syntax-fixtures',name);
  assert.ok(!existsSync(to),to+' already exists');
  const bytes=readFileSync(from),source=bytes.toString('utf8');
  const fixture={name,from,to,beforeHash:hash(bytes),bytes:bytes.length};report.fixtures.push(fixture);
  fixture.oxc=run(oxc,['--ast-only','--source-type',name.endsWith('x')?'tsx':name.endsWith('.ts')?'ts':'js','--file',resolve(from)]);
  fixture.candidate=run(ast,[resolve(from),'--json']);save();
  assert.equal(fixture.oxc.error,null);assert.equal(fixture.oxc.signal,null);assert.equal(fixture.oxc.status,0,name+' Oxc rejection');
  assert.equal(fixture.candidate.error,null);assert.equal(fixture.candidate.signal,null);assert.equal(fixture.candidate.status,0,name+' candidate rejection');
  fixture.reference=normalize(parse(source,{jsx:name.endsWith('x'),sourceType:'module',range:false}));
  fixture.actual=normalize(JSON.parse(fixture.candidate.stdout));
  fixture.exactAst=isDeepStrictEqual(fixture.actual,fixture.reference);save();assert.ok(fixture.exactAst,name+' AST differs');
 }
 report.status='proof-complete';save();
 for(const fixture of report.fixtures){
  assert.equal(hash(readFileSync(fixture.from)),fixture.beforeHash,'source changed during verification');
  renameSync(fixture.from,fixture.to);
  const afterHash=hash(readFileSync(fixture.to));report.moves.push({from:fixture.from,to:fixture.to,afterHash});save();
  assert.equal(afterHash,fixture.beforeHash,'fixture bytes changed');
 }
 report.status='reclassified';save();console.log(`${names.length} fixtures moved unchanged after Oxc acceptance and exact AST proof`);
}catch(error){report.status='failed';report.failure=error.stack;save();throw error;}
