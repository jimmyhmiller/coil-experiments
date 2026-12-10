import assert from 'node:assert/strict';
import {mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {resolve,join} from 'node:path';
import {spawnSync} from 'node:child_process';
const binaries=process.argv.slice(2).map(path=>resolve(path));
assert.ok(binaries.length,'pass AST and/or HIR checker executables');
const directory=mkdtempSync(join(tmpdir(),'declarative-tsx-contract-'));
const cases=[
 ['default-and-named-import','import Main, {value as item} from "module";',true],
 ['default-and-namespace-import','import Main, * as namespace from "module";',true],
 ['quoted-object-property','const value={"name":1};',true],
 ['missing-default-import-comma','import Main {value} from "module";',false],
 ['dangling-default-import-comma','import Main, from "module";',false],
 ['quoted-object-shorthand','const value={"name"};',false],
];
const results=[];
try{
 for(const [name,source,valid]of cases){
  const file=join(directory,name+'.tsx');writeFileSync(file,source);
  for(const binary of binaries){
   const result=spawnSync(binary,[file],{encoding:'utf8',timeout:30000});
   assert.equal(result.signal,null,name+': checker crashed');
   assert.equal(result.status,valid?0:1,name+': '+result.stdout+result.stderr);
   assert.match(result.stdout,valid?/^ok /:/^parse error=/,name+': expected parser result');
   results.push({name,binary,valid,status:result.status,stdout:result.stdout.trim()});
  }
 }
 mkdirSync('target/tsx-declarative',{recursive:true});
 writeFileSync('target/tsx-declarative/declarative-syntax-contract.json',JSON.stringify(results,null,2)+'\n');
 console.log(cases.length+' import/property grammar contracts passed for '+binaries.length+' output(s)');
}finally{rmSync(directory,{recursive:true,force:true});}
