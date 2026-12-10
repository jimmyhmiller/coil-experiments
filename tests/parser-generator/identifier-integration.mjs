// Independent JavaScript acceptance probes for production lexical paths.
// Compile source with Node for an oracle; never execute the source text.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
const [astArg,hirArg,outputArg]=process.argv.slice(2);
assert.ok(astArg&&hirArg&&outputArg,'usage: identifier-integration.mjs AST_CHECK HIR_CHECK REPORT.json');
const checkers={ast:resolve(astArg),hir:resolve(hirArg)};
const hash=file=>createHash('sha256').update(readFileSync(file)).digest('hex');
const report={nodeVersion:process.version,fullMigrationComplete:false,checkerHashes:Object.fromEntries(Object.entries(checkers).map(([k,v])=>[k,hash(v)])),cases:[],differences:[]};
const zero='000000000000000000000000000000000000000000000000';
const cases=[
 ['eof-open-comment-after-semicolon','let x=1; /*unterminated'],
 ['eof-open-comment-only','/*unterminated'],
 ['eof-open-comment-after-block','{} /*unterminated'],
 ['eof-open-comment-after-identifier','value /*unterminated'],
 ['eof-open-comment-after-line-comment',';//closed\n /*unterminated'],
 ['eof-closed-comment-only','/* closed */ //line'],
 ['eof-closed-comment-after-semicolon','let x=1; /* closed */'],
 ['eof-empty-source',''],
 ['eof-whitespace-source',' \t\r\n'],
 ['span-string-open-comment','"x" /*unterminated'],
 ['span-number-open-comment','const x=1/*unterminated'],
 ['span-regexp-open-comment','const r=/x/ /*unterminated'],
 ['span-closed-block-comment','const x=1/*closed*/; "x" /*closed*/;'],
 ['span-line-comment-to-eof','const x=1//line'],
 ['switch-prefix-identifiers','switch (value) { case 0: casey(); defaultValue++; caseπ(); break; default: done(); }'],
 ['switch-escaped-prefix-identifiers',String.raw`switch (value) { case 0: case\u{61}(); default\u{56}alue++; default: done(); }`],
 ['switch-comment-boundaries','switch (value) { case/*a*/0: act(); default/*b*/: done(); }'],
 ['switch-keywords-inside-expressions','switch (value) { case 0: "case"; ({default: 1, case: 2}); default: done(); }'],
 ['switch-duplicate-default','switch (value) { default: act(); default: done(); }'],
 ['switch-failed-child','switch (value) { case 0: casey( ; default: done(); }'],
 ['invalid-break-across-function','while (true) { function invalid() { break; } }'],
 ['invalid-continue-non-loop-label','blockLabel: { continue blockLabel; }'],
 ['invalid-label-across-function','outer: while (condition) { function nested() { break outer; } }'],
 ['module-leading-zero-integer','const x=00;'],
 ['module-leading-zero-octal','const x=0123;'],
 ['module-leading-zero-nonoctal','const x=08;'],
 ['module-leading-zero-fraction','const x=01.2;'],
 ['module-negative-leading-zero-fraction','const x=-01.2;'],
 ['module-leading-zero-exponent','const x=00e2;'],
 ['module-zero-fraction-exponent','const x=0.25e2;'],
 ['long-zero-binding',String.raw`const \u{${zero}61}=1; a;`],
 ['long-zero-member',String.raw`obj.\u{${zero}61};`],
 ['long-zero-continuation',String.raw`const a\u{${zero}30}=1; a0;`],
 ['long-zero-reserved-reference',String.raw`\u{${zero}69}f;`],
 ['long-zero-reserved-binding',String.raw`let \u{${zero}69}f;`],
 ['long-zero-member-keyword',String.raw`obj.\u{${zero}69}f;`],
 ['fixed-escaped-reserved-binding',String.raw`let \u0069f;`],
 ['malformed-suffix','obj.a😀;'],
 ['malformed-escape-suffix',String.raw`obj.a\u{};`],
 ['surrogate',String.raw`let \u{d800};`],
 ['out-of-range',String.raw`let \u{110000};`],
 ['oversized-escape',String.raw`let \u{ffffffffffffffffffffffffffffffff};`],
 ['long-zero-invalid-start',String.raw`let \u{${zero}30};`],
 ['anonymous-function','const f=function(){return 1;};'],
 ['computed-literal-member','class C { static ["factory"](){ return 1; } }'],
 ['numeric-class-member','class C { 42(){return 1;} }'],
 ['destructuring-arrow','const f=({a,...rest})=>a;'],
 ['iterator-pattern','for (let [a,b] of entries) { consume(a,b); }'],
 ['escaped-pattern-target',String.raw`const {a: \u{${zero}62}}=input; b;`],
 ['escaped-function-name',String.raw`const f=function \u{${zero}67}(){return 1;};`],
 ['escaped-class-name',String.raw`const C=class \u{${zero}44}{};`],
 ['string-lone-high-surrogate',String.raw`const x="\uD800";`],
 ['string-lone-low-surrogate',String.raw`const x="\udfff";`],
 ['string-surrogate-pair',String.raw`const x="\ud83d\ude00";`],
 ['string-max-code-point',String.raw`const x="\u{10ffff}";`],
 ['string-long-zero-escape',String.raw`const x="\u{${zero}61}";`],
 ['string-raw-line-separator','const x="a\u2028b";'],
 ['string-raw-paragraph-separator','const x="a\u2029b";'],
 ['string-line-continuation','const x="a\\\r\nb";'],
 ['string-escaped-line-separator','const x="a\\\u2028b";'],
 ['string-nul',String.raw`const x="\0";`],
 ['string-invalid-hex',String.raw`const x="\xZZ";`],
 ['string-empty-code-point',String.raw`const x="\u{}";`],
 ['string-overflow-code-point',String.raw`const x="\u{110000}";`],
 ['string-legacy-octal',String.raw`const x="\01";`],
 ['string-decimal-escape',String.raw`const x="\8";`],
 ['string-raw-line-feed','const x="a\nb";'],
 ['string-raw-carriage-return','const x="a\rb";'],
 ['string-invalid-property',String.raw`const x={"\xZZ":1};`],
];
const directory=mkdtempSync(join(tmpdir(),'coil-identifier-integration-'));
try{
 for(const[name,source]of cases){
  let nodeAccepts=true;try{new Function('"use strict";\n'+source);}catch(error){assert.ok(error instanceof SyntaxError);nodeAccepts=false;}
  const file=join(directory,name+'.js');writeFileSync(file,source);
  const entry={name,source,nodeAccepts,outputs:{}};
  for(const[k,executable]of Object.entries(checkers)){
   const r=spawnSync(executable,[file],{encoding:'utf8',timeout:15000,maxBuffer:1024*1024});assert.ifError(r.error);assert.equal(r.signal,null);assert.ok(r.status===0||r.status===1);
   entry.outputs[k]={status:r.status,stdout:r.stdout,stderr:r.stderr};
   if((r.status===0)!==nodeAccepts)report.differences.push({name,backend:k,expected:nodeAccepts,actual:r.status===0});
  }
  report.cases.push(entry);
 }
 writeFileSync(outputArg,JSON.stringify(report,null,2)+'\n');
 assert.equal(report.differences.length,0,JSON.stringify(report.differences));
 console.log(`${cases.length} independent JavaScript acceptance probes agree for AST and HIR`);
}finally{rmSync(directory,{recursive:true,force:true});}
