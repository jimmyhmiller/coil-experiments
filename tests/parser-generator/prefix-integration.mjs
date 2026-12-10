// Independent syntax-only and complete-tree probes for symbolic prefixes/groups.
// ESTree validates update-target early errors. Node Function compilation is a
// secondary cross-check: it accepts call targets that the simple-target rule
// rejects. Preserve every disagreement; no frontend cases are skipped.
// https://tc39.es/ecma262/2026/multipage/ecmascript-language-expressions.html#sec-update-expressions-static-semantics-early-errors
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
const [astArg, hirArg, reportArg, oldAst, oldHir] = process.argv.slice(2);
assert.ok(astArg && hirArg && reportArg, 'usage: prefix-integration.mjs AST HIR REPORT [OLD_AST OLD_HIR]');
const require = createRequire(new URL('../../benchmarks/typescript-ast-oracle/package.json', import.meta.url));
const { parse } = require('@typescript-eslint/typescript-estree');
assert.equal(require('typescript').version, '6.0.3');
assert.equal(require('@typescript-eslint/typescript-estree/package.json').version, '8.71.2');
const checkers = { ast: resolve(astArg), hir: resolve(hirArg) };
const baseline = oldAst && oldHir ? { ast: resolve(oldAst), hir: resolve(oldHir) } : {};
const hash = file => createHash('sha256').update(readFileSync(file)).digest('hex');
const cases=[], add=(name,source)=>cases.push({name,source});
const operands=['input','(input)','((input))','object.field','object[key]','object?.field','fn()','1','[input]','({value:input})','input+1','input**2','(input**2)','(input+1)','!input','++input','input++','object.field++','(object.field)','(object[key])'];
for(const operator of ['+','-','!','~','++','--']) for(const [i,operand] of operands.entries()) add(operator+'-operand-'+i,'const result='+operator+operand+';');
for(const [i,expression]of ['+ +input','+/*gap*/+input','+\n+input','+ //gap\n+input','- -input','-/*gap*/-input','! !input','!!input','~~input','++(input)','--(object.field)','+(input+1)','((!input)) ** 2','(!input) ** 2','!input ** 2','++input ** 2','(--input) ** 2'].entries()) add('spacing-and-precedence-'+i,'const result='+expression+';');
for(const [i,source]of ['const result=(input + );','const result=++ ;','const result=-- ;','const result=!;','const result=~;','const result=();','const result=((input);','const result=++(input+1);','const result=--(fn());'].entries())add('malformed-'+i,source);
function normalize(value) {
 if (typeof value === 'bigint' || typeof value === 'number' && !Number.isFinite(value) || value instanceof RegExp) return null;
 if (Array.isArray(value)) return value.map(normalize);
 if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().filter(k => value[k] !== undefined).map(k => [k, normalize(value[k])]));
 return value;
}
const report = { fullMigrationComplete: false, nodeVersion: process.version, checkerHashes: Object.fromEntries(Object.entries(checkers).map(([k,p])=>[k,hash(p)])), baselineHashes: Object.fromEntries(Object.entries(baseline).map(([k,p])=>[k,hash(p)])), cases: [], differences: [], baselineDifferences: [], exactAstComparisons: 0, syntaxOracle: "TypeScript-ESTree 8.71.2 / TypeScript 6.0.3", nodeDisagreements: [], referenceRejections: [] };
const directory = mkdtempSync(join(tmpdir(), 'coil-symbolic-prefix-'));
const run = (binary, file, args = []) => { const r = spawnSync(binary, [file, ...args], { encoding:'utf8', timeout:15000, maxBuffer:16*1024*1024 }); assert.ifError(r.error); assert.equal(r.signal,null); assert.ok(r.status===0||r.status===1); return {status:r.status,stdout:r.stdout,stderr:r.stderr}; };
try {
 for (const {name,source} of cases) {
  let nodeAccepts=true, reference, referenceError=null;
  try { new Function('"use strict";\n'+source); } catch(error) {assert.ok(error instanceof SyntaxError);nodeAccepts=false;}
  try {reference=normalize(parse(source,{sourceType:'module',range:false}));} catch(error) {referenceError=error.message;}
  const expected=referenceError===null;
  if(nodeAccepts!==expected)report.nodeDisagreements.push({name,source,nodeAccepts,referenceAccepts:expected,referenceError});
  const file=join(directory,'source.js');writeFileSync(file,source);
  const entry={name,source,nodeAccepts,referenceAccepts:expected,referenceError,outputs:{},baseline:{}};
  for(const [backend,binary]of Object.entries(checkers)){const output=run(binary,file);entry.outputs[backend]=output;if((output.status===0)!==expected)report.differences.push({name,backend,expected,actual:output.status===0});}
  for(const [backend,binary]of Object.entries(baseline)){const output=run(binary,file);entry.baseline[backend]=output;if((output.status===0)!==expected)report.baselineDifferences.push({name,backend,expected,actual:output.status===0});}
  if(expected&&entry.outputs.ast.status===0){
   const output=run(checkers.ast,file,['--json']);assert.equal(output.status,0);const actual=normalize(JSON.parse(output.stdout));report.exactAstComparisons++;if(!isDeepStrictEqual(actual,reference))report.differences.push({name,backend:'exact-ast',actual,expected:reference});
  }
  report.cases.push(entry);
 }
 writeFileSync(reportArg,JSON.stringify(report,null,2)+'\n');
 assert.equal(report.differences.length,0,JSON.stringify(report.differences));
 console.log(`${cases.length} symbolic prefix/group probes pass for AST/HIR, ${report.exactAstComparisons} exact AST comparisons, ${report.nodeDisagreements.length} Node/reference disagreements retained`);
}finally{rmSync(directory,{recursive:true,force:true});}
