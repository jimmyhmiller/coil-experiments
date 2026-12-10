// Independent syntax-only and complete-tree probes for scoped private names.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
const [astArg, hirArg, reportArg, oldAst, oldHir] = process.argv.slice(2);
assert.ok(astArg && hirArg && reportArg, 'usage: private-scope-integration.mjs AST HIR REPORT [OLD_AST OLD_HIR]');
const require = createRequire(new URL('../../benchmarks/typescript-ast-oracle/package.json', import.meta.url));
const { parse } = require('@typescript-eslint/typescript-estree');
assert.equal(require('typescript').version, '6.0.3');
assert.equal(require('@typescript-eslint/typescript-estree/package.json').version, '8.71.2');
const checkers = { ast: resolve(astArg), hir: resolve(hirArg) };
const baseline = oldAst && oldHir ? { ast: resolve(oldAst), hir: resolve(oldHir) } : {};
const hash = file => createHash('sha256').update(readFileSync(file)).digest('hex');
const slash = String.fromCharCode(92), tick = String.fromCharCode(96);
const cases = [], add = (name, source, referenceRejection) => cases.push({ name, source, referenceRejection });
const spellings = [['x', 'x'], ['x', slash + 'u0078'], [slash + 'u0078', 'x'], ['π', slash + 'u{3c0}'], [slash + 'u{3c0}', 'π'], ['𐐀', slash + 'u{10400}']];
for (const [i, [declaration, reference]] of spellings.entries()) {
 add('forward-' + i, 'class C { read(o){return o.#' + reference + ';} #' + declaration + '=1; }');
 add('grouped-' + i, 'class C { #' + declaration + '; read(o){return ((o)).#' + reference + ';} }');
 add('nested-function-' + i, 'class C { #' + declaration + '; read(){function inner(o){return o.#' + reference + ';} return inner;} }');
 add('nested-class-' + i, 'class Outer { create(){return class Inner { read(o){return o.#' + reference + ';} };} #' + declaration + '; }');
 add('outside-' + i, 'class C { #' + declaration + '; } const result=o.#' + reference + ';');
 add('sibling-' + i, 'class A { #' + declaration + '; } class B { read(o){return o.#' + reference + ';} }');
 add('heritage-own-' + i, 'class C extends (o.#' + reference + ') { #' + declaration + '; }');
 add('heritage-outer-' + i, 'class Outer { create(){return class Inner extends (o.#' + reference + ') {};} #' + declaration + '; }');
}
for (const [i, name] of ['x', 'π', slash + 'u0078'].entries())
 add('optional-private-' + i, 'class C { #' + name + '; read(o){return o?.#' + name + ';} }', 'An optional chain cannot contain private identifiers.');
for (const [name, source] of [
 ['grouped-outside', 'const result=(o).#missing;'],
 ['undeclared-in-class', 'class C { read(o){return o.#missing;} }'],
 ['inherited-not-lexical', 'class A { #x; } class B extends A { read(o){return o.#x;} }'],
 ['field-forward', 'class C { #x=this.#y; #y=1; }'],
 ['public-field-forward', 'class C { value=this.#x; #x=1; }'],
 ['static-block-forward', 'class C { static { this.#x; } static #x=1; }'],
 ['computed-key-forward', 'class C { [o.#x](){} #x; }'],
 ['nested-shadow', 'class Outer { #x; create(){return class Inner { #x; read(o){return o.#x;} };} }'],
 ['nested-does-not-leak', 'class Outer { create(){return class Inner { #x; };} read(o){return o.#x;} }'],
 ['public-field-does-not-declare', 'class C { x; read(o){return o.#x;} }'],
 ['quoted-field-does-not-declare', 'class C { "#x"; read(o){return o.#x;} }'],
 ['computed-field-does-not-declare', 'class C { ["#x"]; read(o){return o.#x;} }'],
 ['duplicate-field', 'class C { #x; #x; }'],
 ['duplicate-escaped', 'class C { #x; #' + slash + 'u0078; }'],
 ['duplicate-method', 'class C { #x(){} #x(){} }'],
 ['field-method-collision', 'class C { #x; #x(){} }'],
 ['getter-setter', 'class C { get #x(){return 1;} set #x(value){} }'],
 ['static-getter-setter', 'class C { static get #x(){return 1;} static set #x(value){} }'],
 ['getter-twice', 'class C { get #x(){return 1;} get #x(){return 2;} }'],
 ['static-instance-accessors', 'class C { static get #x(){return 1;} set #x(value){} }'],
 ['field-accessor-collision', 'class C { #x; get #x(){return 1;} }'],
 ['reserved-private-name', 'class C { #constructor; }'],
 ['escaped-reserved-private-name', 'class C { #constr' + slash + 'u0075ctor; }'],
 ['private-declaration-space', 'class C { # x; }'],
 ['private-declaration-comment', 'class C { #/*c*/x; }'],
 ['private-declaration-newline', 'class C { #\nx; }'],
 ['unicode-not-normalized', 'class C { #é; read(o){return o.#e' + slash + 'u0301;} }'],
 ['unicode-escaped-combining', 'class C { #e' + slash + 'u0301; read(o){return o.#é;} }'],
 ['raw-string-not-a-reference', 'const value="o.#missing";'],
 ['raw-template-not-a-reference', 'const value=' + tick + 'o.#missing' + tick + ';'],
 ['comment-not-a-reference', '/* o.#missing */ const value=1;'],
 ['template-code-reference', 'class C { #x; read(o){return ' + tick + 'raw #missing ${o.#x}' + tick + ';} }'],
 ['brand-check', 'class C { #x; has(o){return #x in o;} }'],
 ['escaped-brand-check', 'class C { #x; has(o){return #' + slash + 'u0078 in o;} }'],
 ['delete-private', 'class C { #x; remove(o){return delete o.#x;} }'],
 ['delete-optional-private', 'class C { #x; remove(o){return delete o?.#x;} }'],
 ['delete-public-after-private', 'class C { #x; remove(o){return delete (o.#x).field;} }'],
]) add(name, source);
function normalize(value) {
 if (typeof value === 'bigint' || typeof value === 'number' && !Number.isFinite(value) || value instanceof RegExp) return null;
 if (Array.isArray(value)) return value.map(normalize);
 if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().filter(k => value[k] !== undefined).map(k => [k, normalize(value[k])]));
 return value;
}
const report = { fullMigrationComplete: false, nodeVersion: process.version, checkerHashes: Object.fromEntries(Object.entries(checkers).map(([k,p])=>[k,hash(p)])), baselineHashes: Object.fromEntries(Object.entries(baseline).map(([k,p])=>[k,hash(p)])), cases: [], differences: [], baselineDifferences: [], exactAstComparisons: 0, referenceRejections: [] };
const directory = mkdtempSync(join(tmpdir(), 'coil-private-scopes-'));
const run = (binary, file, args = []) => { const r = spawnSync(binary, [file, ...args], { encoding:'utf8', timeout:15000, maxBuffer:16*1024*1024 }); assert.ifError(r.error); assert.equal(r.signal,null); assert.ok(r.status===0||r.status===1); return {status:r.status,stdout:r.stdout,stderr:r.stderr}; };
try {
 for (const {name,source,referenceRejection} of cases) {
  let expected=true;
  try { new Function('"use strict";\n'+source); } catch(error) {assert.ok(error instanceof SyntaxError);expected=false;}
  const file=join(directory,'source.js');writeFileSync(file,source);
  const entry={name,source,nodeAccepts:expected,outputs:{},baseline:{}};
  for(const [backend,binary]of Object.entries(checkers)){const output=run(binary,file);entry.outputs[backend]=output;if((output.status===0)!==expected)report.differences.push({name,backend,expected,actual:output.status===0});}
  for(const [backend,binary]of Object.entries(baseline)){const output=run(binary,file);entry.baseline[backend]=output;if((output.status===0)!==expected)report.baselineDifferences.push({name,backend,expected,actual:output.status===0});}
  if(expected&&entry.outputs.ast.status===0){
   let reference;try{reference=normalize(parse(source,{sourceType:'module',range:false}));}catch(error){const pinned=referenceRejection===error.message;report.referenceRejections.push({name,message:error.message,pinned});if(!pinned)report.differences.push({name,backend:'reference-rejection',message:error.message});}
   if(reference){const output=run(checkers.ast,file,['--json']);assert.equal(output.status,0);const actual=normalize(JSON.parse(output.stdout));report.exactAstComparisons++;if(!isDeepStrictEqual(actual,reference))report.differences.push({name,backend:'exact-ast',actual,expected:reference});}
  }
  report.cases.push(entry);
 }
 writeFileSync(reportArg,JSON.stringify(report,null,2)+'\n');
 assert.equal(report.differences.length,0,JSON.stringify(report.differences));
 console.log(`${cases.length} private-name scope probes pass for AST/HIR, ${report.exactAstComparisons} exact AST comparisons, ${report.referenceRejections.length} pinned reference rejections`);
}finally{rmSync(directory,{recursive:true,force:true});}
