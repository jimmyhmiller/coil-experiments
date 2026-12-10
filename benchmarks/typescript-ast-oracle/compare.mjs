import { parse } from '@typescript-eslint/typescript-estree';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync, readFileSync, readdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
// Canonicalize JSON-inexpressible host values only. Every AST field, raw
// spelling, default, null, ordered child, and node kind is compared.
function normalize(v) {
  if(typeof v === 'bigint' || (typeof v === 'number' && !Number.isFinite(v))) return null;
  if(v instanceof RegExp) return null;
  if (Array.isArray(v)) return v.map(normalize);
  if (v && typeof v === 'object') return Object.fromEntries(Object.keys(v).sort()
    .filter(k => v[k] !== undefined)
    .map(k => [k,normalize(v[k])]));
  return v;
}
const cases = [
 ["benchmark-js","{ function compute(input) { let x = input + 10; while (x > 0) { x = x - 1; } if (x === 0) { return foo.state({value: [x, input]}); } else { return bar(input); } } }"],
 ["benchmark-ts","{ function compute<T>(input: T, count: number): T { let x: number = count + 10; while (x > 0) { x = x - 1; } if (x === 0) { return input; } else { return input; } } }"],
 ["benchmark.tsx","{ function View(input: Props) { const count: number = input.count + 10; return <Panel count={count}><Label text=\"value\" />{input.children}</Panel>; } }"],
 ['numeric-fast-boundaries', 'const x=[0,1,10,123456789012345,1234567890123456,12345678901234567890,0x20000000000001,0b100000000000000000000000000000000000000000000000000001];'],
 ['basic', 'const x = a + 10; let y = x * -2; y += 3;'],
 ['function', 'function compute(input) { let x = input + 10; while (x > 0) { x = x - 1; } if (x === 0) { return foo.state({value: [x, input]}); } else { return bar(input); } }'],
 ['typed-function', 'function f<T>(x:T):T{return x;}'],
 ['type-alias', 'type A<T extends string = string> = T[] | {value?:T};'],
 ['arrows', 'const f = async <T>(x:T):T => x; const g = (x=1) => { return x; };'],
 ['literals', String.raw`const a = "hello\n\u{1f600}"; const \u0062 = 0x1f; const c = [true,false,null,1_000,0b101,0o77];`],
 ['loops', 'for(let i=0;i<3;i++){if(i)continue;} for(const x of values){sink(x);} for(key in object){sink(key);}'],
 ['conditional', 'const x = ready ? a && b : c ?? d; do { work(); } while(ready);'],
 ['try-switch', 'try {work();} catch(error) {recover(error);} finally {cleanup();} switch(x){case 1: break; default: done();}'],
 ['binding', 'const {x,y:z=1,...rest} = input; let [a,,...tail] = values;'],
 ['jsx', 'const x=<A x="a&amp;b" enabled> hi {a}<B {...props}/></A>;'],
 ['jsx-unicode-text.tsx', 'const x=<div>你好 😀 café 1.25 &amp; return {value} world</div>;'],
 ['template-unicode-text', 'const x=`你好 😀 café ${obj.x} 1.25 & return`;'],
 ['templates', 'const x = `hello ${name}!`; const y=tag`a${x}b`;'],
 ['members', 'const x = obj.x[a](b,...rest);'],
 ['unicode-member-names', 'obj.π; obj.café; obj.𐐀; obj.á; obj.a‌; obj.if; obj.π(π, café);'],
 ['escaped-member-names', String.raw`obj.\u0061; obj.\u{3c0}; obj.a\u0030; obj.\u{000061}; obj.\u{0000000000000061}; obj.\u0069f; obj.\u{10400};`],
 ['optional-unicode-member-names', String.raw`obj?.π; obj?.\u0061; obj?.\u{10400};`],
 ['lexer-identifier-references', String.raw`const \u{0000000000000061}=1; a; const π=2; function \u0066(café){return café+π;}`],
 ['numeric-type-spans', 'type N = 1.25 | -2.5 | 0xff | 123n; type M = { 0.5: string; 0x10?: boolean; 1_000: number; };'],
 ['numeric-type-binding-key', 'type M = { 1.25: number }; type F = ({1.25: value}: M) => void;'],
 ['types', 'type A = [string, number?, ...boolean[]]; type B = keyof A | typeof obj;'],
 ['generic-types', 'type A = NS.Box<string, number>; type B<T> = T extends string ? T : never;'],
 ['classes','class Box<T> extends Base implements Shape<T> {value:T; constructor(public x:T){} get(){return this.value;} static {boot();}}'],
 ['interface','interface Box<T> extends Base<T> {value?:T; readonly size:number; method(x:T):T;}'],
 ['callable-types','type F = <T>(x:T,...rest:T[]) => T; type C = new(x:number)=> object;'],
 ['mapped','type A<T> = { readonly [K in keyof T as K]?: T[K] };'],
 ['import-type','type A = import("m").Box<string>; type B = typeof import("m");'],
 ['predicates','type F = (x:unknown) => x is string; type G = (x:unknown) => asserts x is string;'],
 ['namespace','namespace Outer.Inner {export type T = string; export function f(x:T){return x;}}'],
 ['enum','const enum E { A, B=2, "c"="value" }'],
 ['imports','import Default, {type Shape, value as local} from "m" with {type:"json"}; export {local as value};'],
 ['exports','export const x=1; export default function f(){return x;} export type {Shape} from "m"; export * from "n";'],
 ['assertions','const x = value as string; const y = value satisfies Shape; const z = value!;'],
 ['optional-chain','const x = obj?.x.y?.(a); const y=(obj?.x).y;'],
 ['bigint-regexp',String.raw`const a = 0x123456789abcdef0123456789n; const b=/a[b/]+/gi;`],
 ['keywords','async function f(){await work(); const x=typeof a; return new Box(1);}'],
 ["template-escapes","const y=tag`a\\xZb${value}c`;"],
 ["tagged-invalid-unicode","tag`\\u{110000}`;"],
 ['template-newlines','const x = `a\r\nb\rc`;'],
 ['leading-zero-unicode-escape',String.raw`const x = "\u{000000000061}";`],
];
if(process.argv.includes('--fixtures')) {
 const fixtureDir=resolve('benchmarks/react-hir-syntax-fixtures');
 for(const file of readdirSync(fixtureDir).filter(x=>/\.(js|jsx|ts|tsx)$/.test(x))) cases.push([file,readFileSync(join(fixtureDir,file),'utf8')]);
}
const checker=resolve(process.argv[2] ?? 'target/react-ast-check');
const dir=mkdtempSync(join(tmpdir(),'coil-ast-oracle-'));
let failures=0, compared=0, referenceRejects=0, referenceDivergences=0;
const expectedReferenceRejects=new Map([['typescript-enums.ts','Computed property names are not allowed in enums.'],['typescript-structured-imports.ts',"'=' expected."]]);
try {
 for(const [name,source] of cases){
  const file=join(dir,`${name}.tsx`);writeFileSync(file,source);
  let reference;
  try { reference=normalize(parse(source,{jsx:name==='jsx'||(name.endsWith('.tsx')||name.endsWith('.jsx')),sourceType:'module',range:false})); }
  catch(error) { if(expectedReferenceRejects.get(name)!==error.message){failures++;console.error(`UNEXPECTED REFERENCE REJECT ${name}: ${error.message}`);}else{referenceRejects++;console.log(`reference rejection (pinned): ${name}: ${error.message}`);} continue; }
  compared++;
  const result=spawnSync(checker,[file,'--json'],{encoding:'utf8',timeout:15000,maxBuffer:64*1024*1024});
  if(result.status!==0){console.error(`FAIL ${name}: ${result.stdout.slice(-1000)} ${result.stderr}`);failures++;continue;}
  const actual=normalize(JSON.parse(result.stdout));
  // TypeScript 6.0.3 preserves this invalid escape as cooked text. Native JS
  // correctly supplies undefined to the tag; ESTree represents that as null.
  // Pin this one upstream discrepancy, comparing every other field unchanged.
  if(name==='tagged-invalid-unicode') {
    const a=actual.body[0].expression.quasi.quasis[0].value;
    const r=reference.body[0].expression.quasi.quasis[0].value;
    if(a.cooked!==null || r.cooked!=="\\u{110000}" || a.raw!==r.raw) {
      failures++;console.error('FAIL tagged-invalid-unicode: unexpected oracle discrepancy');continue;
    }
    r.cooked=null;
    if(!isDeepStrictEqual(actual,reference)) {failures++;console.error('FAIL tagged-invalid-unicode: additional tree differences');continue;}
    referenceDivergences++;console.log('known TypeScript cooked-value discrepancy: tagged-invalid-unicode');continue;
  }
  if(!isDeepStrictEqual(actual,reference)){
   failures++;writeFileSync(join(dir,`${name}.actual.json`),JSON.stringify(actual,null,2));
   writeFileSync(join(dir,`${name}.expected.json`),JSON.stringify(reference,null,2));
   console.error(`FAIL ${name}: tree differs (${dir}/${name}.{actual,expected}.json)`);
  }else console.log(`ok ${name}`);
 }
 if(failures){console.error(`${failures}/${cases.length} AST cases failed; artifacts retained at ${dir}`);process.exitCode=1;}
 else {console.log(`all ${compared-referenceDivergences} native AST trees match TypeScript-ESTree; ${referenceRejects} pinned reference rejections; ${referenceDivergences} pinned upstream discrepancy`);rmSync(dir,{recursive:true});}
}catch(error){console.error(error);console.error(`artifacts: ${dir}`);process.exitCode=1;}
