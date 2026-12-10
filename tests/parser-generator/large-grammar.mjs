// Development regression for generated expression depth. These are ordinary
// PEG choices/sequences, deliberately independent of the JS/TS grammar.
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve, join } from 'node:path';
const project = fileURLToPath(new URL('../../', import.meta.url));
const arg = process.env.COIL_COMPILER || 'coil', compiler = arg.includes('/') ? resolve(arg) : arg;
const alternatives = Array.from({length:4096}, (_,i)=>`(seq (lit "a") (lit "${String(i).padStart(4,'0')}") (ref leaf))`);
const rules = `[(root (choice ${alternatives.join('\n')} (lit "a4095!"))) (leaf (lit "!"))]`;
const source = `(module large-grammar-regression)
(import "coil.primitive" :as p)
(import "experiments.parser-generator.generator" :use [define-recognizer define-parser])
(import "experiments.parser-generator.runtime" :as runtime)
(define-recognizer choice-prefix root ${rules})
(define-parser choice-tree root ${rules})
(define-recognizer long-sequence root [(root (seq ${Array(4096).fill('(lit "x")').join(' ')} (end)))])
(deftest large-choice-preserves-order-cst-and-resource-failures
 (let [nodes (p/cast (ptr runtime/Node) (p/alloc-stack (array runtime/Node 2)))
       first (choice-prefix "a0000!" 0 2)
       last (choice-prefix "a4095!tail" 0 2)
       missing (choice-prefix "a4095?" 0 2)
       depth (choice-prefix "a4095!" 0 1)
       tree (choice-tree "a4095!" nodes 2 2)]
  (assert (.ok first)) (assert (= (.consumed first) 6))
  (assert (.ok last)) (assert (= (.consumed last) 6))
  (assert (= (.error missing) runtime/SYNTAX)) (assert (= (.offset missing) 5))
  (assert (= (.error depth) runtime/DEPTH)) (assert (= (.offset depth) 5))
  (assert (.ok tree)) (assert (= (.count tree) 2))
  (assert (= (.start (p/index nodes 0)) 0)) (assert (= (.end (p/index nodes 0)) 6))
  (assert (= (.next (p/index nodes 0)) 2))
  (assert (= (.start (p/index nodes 1)) 5)) (assert (= (.end (p/index nodes 1)) 6))
  (assert (= (.next (p/index nodes 1)) 2))
  (let [capacity (choice-tree "a4095!" nodes 1 2)]
   (assert (= (.error capacity) runtime/CAPACITY)) (assert (= (.offset capacity) 5)))))
(deftest large-sequence-keeps-consumption-and-failure-offsets
 (let [ok (long-sequence "${'x'.repeat(4096)}" 0 1)
       short (long-sequence "${'x'.repeat(4095)}?" 0 1)]
  (assert (.ok ok)) (assert (= (.consumed ok) 4096))
  (assert (= (.error short) runtime/SYNTAX)) (assert (= (.offset short) 4095))))
`;
mkdirSync(join(project,'target/generic-parser-migration'),{recursive:true});
if (process.argv.includes('--emit-only')) { const file=join(project,'target/generic-parser-migration/large-grammar-repro.coil');writeFileSync(file,source);console.log(file);process.exit(0); }
const dir=mkdtempSync(join(project,'target/large-grammar-')),file=join(dir,'regression.coil');
writeFileSync(file,source);
const result=spawnSync(compiler,['test',file,'--debug-checks','--sanitize=address'],{cwd:join(project,'src/experiments/parser-generator'),encoding:'utf8',detached:true,timeout:1200000,maxBuffer:2*1024*1024});
if (result.error?.code === 'ETIMEDOUT') { try { process.kill(-result.pid, 'SIGTERM'); } catch (error) { if (error.code !== 'ESRCH') throw error; } }
assert.ifError(result.error); assert.equal(result.status,0,`retained ${file}\n${result.stdout}\n${result.stderr}`);
console.log('4,096-alternative choice and 4,096-element sequence pass with ASan, exact CST spans and fatal resource diagnostics');
rmSync(dir,{recursive:true,force:true});
