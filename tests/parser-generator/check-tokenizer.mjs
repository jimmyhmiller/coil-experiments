// Development-only rejection checks. A malformed declaration must never emit
// a runnable native lexer, even if no generated function is called by main.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, existsSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';
const project=fileURLToPath(new URL('../../',import.meta.url));
const arg=process.env.COIL_COMPILER||'coil',compiler=arg.includes('/')?resolve(arg):arg;
const cases=[
 ['empty-rules','[] [(emit 1 r)]','define-lexer expects NAME'],
 ['malformed-first-rule','[42] [(emit 1 r)]','define-lexer expects NAME'],
 ['malformed-other-rule','[(r (lit "a")) (broken)] [(emit 1 r)]','rule expects (NAME EXPRESSION)'],
 ['empty-alternatives','[(r (lit "a"))] []','lexer needs a nonempty alternative vector'],
 ['list-alternatives','[(r (lit "a"))] ((emit 1 r))','lexer needs a nonempty alternative vector'],
 ['unknown-action','[(r (lit "a"))] [(native 1 r)]','lexer alternative must be'],
 ['wrong-action-arity','[(r (lit "a"))] [(emit 1 r 0)]','lexer alternative must be'],
 ['noninteger-kind','[(r (lit "a"))] [(emit "word" r)]','metadata must be an integer'],
 ['nonsymbol-rule','[(r (lit "a"))] [(emit 1 "r")]','lexer rule must be a symbol'],
 ['missing-rule','[(r (lit "a"))] [(emit 1 missing)]','undefined lexer rule'],
 ['empty-token','[(r (lit ""))] [(emit 1 r)]','lexer rules must consume input'],
 ['nullable-skip','[(r (opt (lit "a")))] [(skip r 0)]','lexer rules must consume input'],
 ['negative-flags','[(r (lit "a"))] [(skip r -1)]','skipped-trivia flags must be nonnegative'],
 ['native-metadata-escape','[(r (lit "a"))] [(skip r (native code))]','metadata must be an integer'],
 ['native-recognition-escape','[(r (native code))] [(emit 1 r)]','unknown grammar operator'],
 ['undefined-grammar-rule','[(r (ref missing))] [(emit 1 r)]','undefined grammar rule'],
 ['left-recursion','[(r (ref r))] [(emit 1 r)]','left recursion'],
 ['nullable-inner-loop','[(r (seq (many (lit "")) (lit "a")))] [(emit 1 r)]','repetition operand can succeed without consuming input'],
 ['unreachable-utf8','[(r (lit "a")) (unused (utf8-range -1 42))] [(emit 1 r)]','utf8-range expects ordered Unicode scalar bounds'],
 ['unreachable-reference','[(r (lit "a")) (unused (ref missing))] [(emit 1 r)]','undefined grammar rule'],
 ['unreachable-loop','[(r (lit "a")) (unused (many (lit "")))] [(emit 1 r)]','repetition operand can succeed without consuming input'],
 ['unreachable-recursion','[(r (lit "a")) (unused (ref unused))] [(emit 1 r)]','left recursion'],
 ['internal-lowered-opcode','[(r (byte-choices []))] [(emit 1 r)]','unknown grammar operator'],
];
const declarations=cases.map(([name,declaration,diagnostic])=>[name,'(define-lexer invalid '+declaration+')',diagnostic]);
declarations.push(
 ['empty-goals','(define-lexers [] [(r (lit "a"))])','lexer goals must be a nonempty vector'],
 ['malformed-goal','(define-lexers [42] [(r (lit "a"))])','lexer goal must be [NAME ALTERNATIVES]'],
 ['nonsymbol-goal','(define-lexers [[42 [(emit 1 r)]]] [(r (lit "a"))])','lexer goal must be [NAME ALTERNATIVES]'],
 ['duplicate-goals','(define-lexers [[same [(emit 1 r)]] [same [(emit 2 r)]]] [(r (lit "a"))])','duplicate lexer goal name'],
 ['bad-later-goal','(define-lexers [[first [(emit 1 r)]] [second [(emit 2 missing)]]] [(r (lit "a"))])','undefined lexer rule'],
 ['nullable-later-goal','(define-lexers [[first [(emit 1 r)]] [second [(emit 2 empty)]]] [(r (lit "a")) (empty (lit ""))])','lexer rules must consume input'],
 ['native-shared-graph','(define-lexers [[first [(emit 1 r)]]] [(r (native code))])','unknown grammar operator'],
 ['empty-shared-rules','(define-lexers [[first [(emit 1 r)]]] [])','define-lexers expects GOALS']
);
mkdirSync(join(project,'target/generic-parser-migration'),{recursive:true});
const directory=mkdtempSync(join(project,'target/tokenizer-invalid-'));
for(const[name,declaration,diagnostic]of declarations){
 const file=join(directory,name+'.coil'),executable=join(directory,name);
 writeFileSync(file,`(module invalid-lexer)\n(import "experiments.parser-generator.tokenizer" :use [define-lexer define-lexers])\n${declaration}\n(defn main [] (-> i64) 0)\n`);
 for(const args of [['check',file],['build',file,'--release','-o',executable]]){
  const result=spawnSync(compiler,args,{cwd:join(project,'src/experiments/parser-generator'),encoding:'utf8',timeout:60000,maxBuffer:1024*1024});
  assert.ifError(result.error);assert.equal(result.signal,null,name);
  assert.equal(result.status,1,`${name}: ordinary compilation failure required; retained ${file}\n${result.stdout}\n${result.stderr}`);
  assert.ok((result.stdout+result.stderr).includes(diagnostic),`${name}: missing ${diagnostic}\n${result.stdout}\n${result.stderr}`);
  assert.ok(!existsSync(executable),`${name}: malformed declaration emitted an executable`);
 }
 console.log('ok '+name);
}
writeFileSync(join(project,'target/generic-parser-migration/tokenizer-invalid-results.json'),JSON.stringify({cases:declarations.length,checkAndNativeBuild:true,nativeRecognitionCallbacksAccepted:false,allRejected:true},null,2)+'\n');
rmSync(directory,{recursive:true,force:true});
console.log(`${declarations.length} invalid lexer declarations rejected by check and native build; no executables emitted`);
