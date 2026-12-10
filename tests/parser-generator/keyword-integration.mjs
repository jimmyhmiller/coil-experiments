// Independent syntax-only and complete-tree probes for keyword prefixes.
// ESTree supplies syntax/complete-tree checks. Node module syntax checking is
// a secondary oracle; it compiles the original program without executing it.
// Preserve every disagreement; no frontend cases are skipped.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
const [astArg, hirArg, reportArg, oldAst, oldHir] = process.argv.slice(2);
assert.ok(astArg && hirArg && reportArg, 'usage: keyword-integration.mjs AST HIR REPORT [OLD_AST OLD_HIR]');
const require = createRequire(new URL('../../benchmarks/typescript-ast-oracle/package.json', import.meta.url));
const { parse } = require('@typescript-eslint/typescript-estree');
assert.equal(require('typescript').version, '6.0.3');
assert.equal(require('@typescript-eslint/typescript-estree/package.json').version, '8.71.2');
const checkers = { ast: resolve(astArg), hir: resolve(hirArg) };
const baseline = oldAst && oldHir ? { ast: resolve(oldAst), hir: resolve(oldHir) } : {};
const hash = file => createHash('sha256').update(readFileSync(file)).digest('hex');
const cases=[],add=(name,source)=>cases.push({name,source});
const operands=['input','(input)','object.field','object[key]','object?.field','fn()','1','(input+1)','!input','++input','input**2','(input**2)','typeof input'];
for(const operator of ['typeof','void','delete']) for(const [i,operand]of operands.entries())add(operator+'-'+i,'function f(input,object,key){const result='+operator+' '+operand+';return result;}');
for(const[i,operand]of operands.entries())add('await-'+i,'async function f(input,object,key){return await '+operand+';}');
for(const[i,operand]of operands.entries())add('yield-'+i,'function* f(input,object,key){yield '+operand+';}');
for(const[i,expression]of ['new Thing','new Thing()','new Thing(input)','new object.Thing(input)','new Thing().field','new Thing().method()','new Thing(input).field','new new Thing()','new (factory())(input)','new Thing<T>(input)','new.target','new . target','new/*gap*/./*gap*/target','new.foo','new.','new..target','new?.target'].entries())add('construct-'+i,'function f(input,object,key){return '+expression+';}');
for(const[i,expression]of ['typeof/*gap*/input','void\ninput','delete/*gap*/object.field','typeof void input','void typeof input','delete (object.field)','typeof','void','delete','new','await','yield'].entries())add('spacing-or-missing-'+i,'function f(input,object,key){return '+expression+';}');
for(const identifier of ['typeofx','voided','deleted','awaiting','yielded','newThing'])add('boundary-'+identifier,'const result='+identifier+';');
for(const[name,source]of [
 ['meta-outside-function','const result=new.target;'],
 ['meta-escaped-property','function f(){return new.ta\\u0072get;}'],
 ['yield-empty','function* f(){yield;}'],
 ['yield-delegate','function* f(){yield* values;}'],
 ['yield-linebreak','function* f(){yield\nvalue;}'],
 ['private-delete','class C { #x; f(o){return delete o.#x;} }'],
 ['optional-private-delete','class C { #x; f(o){return delete o?.#x;} }'],
 ['public-delete-after-private','class C { #x; f(o){return delete (o.#x).field;} }'],
])add(name,source);
function normalize(value) {
 if (typeof value === 'bigint' || typeof value === 'number' && !Number.isFinite(value) || value instanceof RegExp) return null;
 if (Array.isArray(value)) return value.map(normalize);
 if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().filter(k => value[k] !== undefined).map(k => [k, normalize(value[k])]));
 return value;
}
const report = { fullMigrationComplete: false, nodeVersion: process.version, checkerHashes: Object.fromEntries(Object.entries(checkers).map(([k,p])=>[k,hash(p)])), baselineHashes: Object.fromEntries(Object.entries(baseline).map(([k,p])=>[k,hash(p)])), cases: [], differences: [], baselineDifferences: [], baselineAstComparisons: [], exactAstComparisons: 0, syntaxOracle: "TypeScript-ESTree 8.71.2 / TypeScript 6.0.3", nodeOracle: "node --check --input-type=module", nodeDisagreements: [], referenceRejections: [] };
const directory = mkdtempSync(join(tmpdir(), 'coil-keyword-prefix-'));
const run = (binary, file, args = []) => { const r = spawnSync(binary, [file, ...args], { encoding:'utf8', timeout:15000, maxBuffer:16*1024*1024 }); assert.ifError(r.error); assert.equal(r.signal,null); assert.ok(r.status===0||r.status===1); return {status:r.status,stdout:r.stdout,stderr:r.stderr}; };
try {
 for (const {name,source} of cases) {
  let reference, referenceError=null;
  const nodeCheck=spawnSync(process.execPath,['--check','--input-type=module'],{input:source,encoding:'utf8',timeout:15000,maxBuffer:1024*1024});
  assert.ifError(nodeCheck.error);assert.equal(nodeCheck.signal,null);assert.ok(nodeCheck.status===0||nodeCheck.status===1);
  if(nodeCheck.status===1)assert.match(nodeCheck.stderr,/SyntaxError:/);
  const nodeAccepts=nodeCheck.status===0;
  try {reference=normalize(parse(source,{sourceType:'module',range:false}));} catch(error) {referenceError=error.message;}
  const expected=referenceError===null;
  if(nodeAccepts!==expected)report.nodeDisagreements.push({name,source,nodeAccepts,referenceAccepts:expected,referenceError});
  const file=join(directory,'source.js');writeFileSync(file,source);
  const entry={name,source,nodeAccepts,referenceAccepts:expected,referenceError,outputs:{},baseline:{}};
  for(const [backend,binary]of Object.entries(checkers)){const output=run(binary,file);entry.outputs[backend]=output;if((output.status===0)!==expected)report.differences.push({name,backend,expected,actual:output.status===0});}
  for(const [backend,binary]of Object.entries(baseline)){const output=run(binary,file);entry.baseline[backend]=output;if((output.status===0)!==expected)report.baselineDifferences.push({name,backend,expected,actual:output.status===0});}
  if(expected&&entry.outputs.ast.status===0){
   const output=run(checkers.ast,file,['--json']);assert.equal(output.status,0);const actual=normalize(JSON.parse(output.stdout));report.exactAstComparisons++;
   if(!isDeepStrictEqual(actual,reference)){
    report.differences.push({name,backend:'exact-ast',actual,expected:reference});
    if(baseline.ast){const before=run(baseline.ast,file,['--json']);report.baselineAstComparisons.push({name,statusMatches:before.status===output.status,completeOutputMatches:before.stdout===output.stdout&&before.stderr===output.stderr});}
   }
  }
  report.cases.push(entry);
 }
 writeFileSync(reportArg,JSON.stringify(report,null,2)+'\n');
 assert.equal(report.differences.length,0,JSON.stringify(report.differences));
 console.log(`${cases.length} keyword-prefix probes pass for AST/HIR, ${report.exactAstComparisons} exact AST comparisons, ${report.nodeDisagreements.length} Node/reference disagreements retained`);
}finally{rmSync(directory,{recursive:true,force:true});}
