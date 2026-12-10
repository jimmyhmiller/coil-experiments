#!/usr/bin/env node
// Mutate an isolated source snapshot, compile normally, and execute the results.
import assert from 'node:assert/strict';
import {cpSync,readFileSync,writeFileSync,mkdirSync,mkdtempSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {resolve,join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {parse,head,replacements} from '../tests/parser-generator/coil-source.mjs';
const project=resolve(dirname(fileURLToPath(import.meta.url)),'..');
mkdirSync(join(project,'target/grammar-authority'),{recursive:true});
const work=mkdtempSync(join(project,'target/grammar-authority/run-'));
for(const member of ['react-hir-frontend','parser-generator'])cpSync(join(project,'src/experiments',member),join(work,'src/experiments',member),{recursive:true,filter:path=>!path.split('/').includes('target')});
mkdirSync(join(work,'benchmarks'),{recursive:true});
for(const name of ['react-hir-check.coil','react-ast-check.coil'])cpSync(join(project,'benchmarks',name),join(work,'benchmarks',name));
writeFileSync(join(work,'Coil.toml'),'[workspace]\nname="experiments"\nmembers=["src/experiments/react-hir-frontend","src/experiments/parser-generator"]\n');
const grammarPath=join(work,'src/experiments/react-hir-frontend/tsx_grammar.coil');
const original=readFileSync(grammarPath,'utf8');
const compiler=process.env.COIL_COMPILER||'coil';
const results=[];
function run(exe,args,label,expected=0){
  const result=spawnSync(exe,args,{cwd:work,encoding:'utf8',maxBuffer:32*1024*1024,timeout:300000});
  writeFileSync(join(work,label+'.log'),(result.stdout||'')+(result.stderr||''));
  if(expected===0)assert.equal(result.status,0,label+': '+(result.stderr||result.stdout));
  else assert.ok(result.status!==0&&!result.signal,label+' unexpectedly succeeded or crashed');
  results.push({label,status:result.status});return result;
}
function replaceForm(source,name,text){let found;function walk(n){if(head(n)===name&&!found)found=n;else n.children?.forEach(walk);}parse(source).forEach(walk);assert.ok(found,name+' missing');return replacements(source,[{...found,text}]);}
let changed=replaceForm(original,'while-production','(while-production [(keyword "while") (rule expression) (rule statement)])');
changed=replaceForm(changed,'else-clause-production','(else-clause-production [(keyword "otherwise") (rule statement)])');
changed=replaceForm(changed,'do-while-production','(do-while-production [(keyword "repeat") (rule statement) (keyword "until") (terminal lparen) (rule expression) (terminal rparen) (terminator semicolon)])');
changed=replaceForm(changed,'try-production','(try-production [(keyword "attempt") (rule block)])');
changed=replaceForm(changed,'catch-clause-production','(catch-clause-production [(keyword "rescue") (terminal lbracket) (rule binding) (terminal rbracket) (rule block)])');
changed=replaceForm(changed,'type-annotation-production','(type-annotation-production [(terminal tilde) (rule type)])');
changed=replaceForm(changed,'less-than','(less-than 64)');
const word=parse(changed).find(n=>n.children?.[1]?.text==='javascript-word-operators');
assert.ok(word);const wordText=changed.slice(word.start,word.end);assert.ok(wordText.includes('"in" 40'));
changed=replacements(changed,[{...word,text:wordText.replace('"in" 40','"among" 40')}]);
writeFileSync(grammarPath,changed);
const source='let i=0; while i @ 3 { i=i+1; }\nif(i>1){ i=2; } otherwise { i=3; }\nrepeat { i=i+1; } until(i@4);\nattempt { work(); } rescue [failure] { handle(failure); } finally { done(); }\nfunction f(a ~ number) ~ number { return a; }\nconst x ~ number=1; const g=(p ~ number) ~ number=>p;\nconst relation=input among object;\nconst view=@Panel value={i}>text@Label/>@/Panel>;\n';
writeFileSync(join(work,'changed.tsx'),source);
for(const [mode,file]of[['hir','react-hir-check.coil'],['ast','react-ast-check.coil']]){
  const binary=join(work,mode);
  run(compiler,['build',join('benchmarks',file),'-O1','-o',binary],mode+'-build');
  const parsed=run(binary,[join(work,'changed.tsx'),mode==='hir'?'--dump-ir':'--json'],mode+'-changed-grammar');
  if(mode==='hir'){assert.match(parsed.stdout,/cf\.cond_br/);assert.match(parsed.stdout,/js\.try/);}
  else {const tree=JSON.parse(parsed.stdout);assert.ok(tree.body.some(n=>n.type==='VariableDeclaration'&&n.declarations.some(d=>d.init?.type==='BinaryExpression'&&d.init.operator==='among')));assert.ok(tree.body.some(n=>n.type==='VariableDeclaration'&&n.declarations.some(d=>d.init?.type==='JSXElement')));}
  for(const [label,text]of[['old-else','if(x){work();}else{done();}'],['old-do','do{work();}while(x);'],['old-try','try{work();}catch(e){handle(e);}'],['old-annotation','function f(a:number):number{return a;}'],['old-word','const value=input in object;'],['old-jsx','const view=<Panel/>;']]){
    const path=join(work,label+'.tsx');writeFileSync(path,text);run(binary,[path],mode+'-'+label,1);
  }
}
writeFileSync(grammarPath,replaceForm(original,'while-production','(while-production [(keyword "while") (terminal lparen) (rule expression) (terminal rparen)])'));
const missing=run(compiler,['check','benchmarks/react-hir-check.coil','-O1'],'missing-body',1);
assert.match(missing.stderr,/no \(rule \.\.\.\) step for role:/,'missing grammar role must report a declaration error');
let scanner=original;const classes=parse(scanner).find(n=>n.children?.[1]?.text==='scanner-classes');assert.ok(classes);
const classText=scanner.slice(classes.start,classes.end);assert.ok(classText.includes('(single-quote (byte 39))'));
scanner=replacements(scanner,[{...classes,text:classText.replace('(single-quote (byte 39))','(single-quote (byte 64))')}]);writeFileSync(grammarPath,scanner);
writeFileSync(join(work,'scanner.coil'),`(module scanner-authority)
(import "coil.primitive" :as p)
(import "coil.simd" :as v)
(import "experiments.react-hir-frontend.frontend" :as frontend)
(import "experiments.react-hir-frontend.lexical" :as lexical)
(defn main [] (-> i64)
  (let [text "'x' @y@" bytes (v/vload-partial [u8 8] (data text) (len text) (v/vzero [u8 8]))
        scalar (lexical/classify-lexical-scalar bytes (len text) (cast u8 0) false (lexical/lexical-initial-state))
        fused (frontend/classify-frontend bytes (len text) (cast u8 0) false (frontend/frontend-initial-state))]
    (assert (= (.string-bits scalar) (cast u64 112)))
    (assert (= (.string-bits (.lexical fused)) (cast u64 112))) 0))
`);
run(compiler,['run','scanner.coil','-O1'],'scanner-alphabet');
writeFileSync(join(work,'results.json'),JSON.stringify({work,results},null,2)+'\n');
console.log('grammar authority: production shapes, keywords, annotations, operators, JSX delimiters, missing roles, and scanner alphabet verified');
console.log('retained source, binaries, and logs: '+work);
