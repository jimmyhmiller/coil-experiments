import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { xhtmlEntities } = require('./node_modules/@typescript-eslint/typescript-estree/dist/jsx/xhtml-entities.js');
const names = Object.keys(xhtmlEntities).sort();
const bytes = [];
const offsets = [0];
const values = [];
for (const name of names) {
  bytes.push(...Buffer.from(name));
  offsets.push(bytes.length);
  const characters = [...xhtmlEntities[name]];
  if (characters.length !== 1) throw new Error(`Entity ${name} needs multiple codepoints`);
  values.push(characters[0].codePointAt(0));
}
const array = (name, type, entries) => `(defn ${name} [] (-> (ptr ${type}))\n  (p/cast (ptr ${type}) (p/alloc-static (array ${type} ${entries.length}) [\n${Array.from({length: Math.ceil(entries.length / 24)}, (_, i) => `    ${entries.slice(i * 24, (i + 1) * 24).join(' ')}`).join('\n')}\n  ])))\n`;
writeFileSync(new URL('../../src/experiments/react-hir-frontend/xhtml_entities.coil', import.meta.url), `;; Generated factual character-name mappings matching typescript-estree 8.71.2.\n;; Source: typescript-eslint, MIT license; generator is in benchmarks/typescript-ast-oracle.\n(module experiments.react-hir-frontend.xhtml-entities)\n(import "coil.primitive" :as p)\n\n${array('names', 'u8', bytes)}\n${array('offsets', 'u32', offsets)}\n${array('values', 'u32', values)}\n(defn lookup [(source (ptr u8)) (start u32) (end u32)] (-> u32)\n  (let [text (names) positions (offsets) points (values)\n        (mut low) 0 (mut high) ${names.length} (mut found) (cast u32 4294967295)]\n    (loop (if (>= (load low) (load high)) (break)\n      (let [middle (p/idiv (+ (load low) (load high)) 2)\n            begin (load (p/index positions middle))\n            limit (load (p/index positions (+ middle 1)))\n            width (- end start) name-width (- limit begin)\n            (mut index) (cast u32 0) (mut comparison) 0]\n        (loop (if (or (>= (load index) width) (>= (load index) name-width) (!= (load comparison) 0)) (break)\n          (let [a (load (p/index source (cast i64 (+ start (load index)))))\n                b (load (p/index text (cast i64 (+ begin (load index)))))]\n            (store! comparison (- (cast i64 a) (cast i64 b)))\n            (set! index (+ (load index) (cast u32 1))))))\n        (if (= (load comparison) 0) (store! comparison (- (cast i64 width) (cast i64 name-width))) 0)\n        (if (= (load comparison) 0) (do (store! found (load (p/index points middle))) (break))\n          (if (< (load comparison) 0) (store! high middle) (store! low (+ middle 1)))))))\n    (load found)))\n`);
