import assert from 'node:assert/strict';
import {readFileSync, readdirSync, existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {parse, head} from './coil-source.mjs';
const core = new URL('../../src/experiments/parser-generator/', import.meta.url);
const frontend = new URL('../../src/experiments/react-hir-frontend/', import.meta.url);
const read = (base, name) => readFileSync(new URL(name, base), 'utf8');
const imports = source => parse(source).filter(n=>head(n)==='import').map(n=>JSON.parse(n.children[1].text));
for (const file of readdirSync(core).filter(f=>f.endsWith('.coil')&&!f.endsWith('_test.coil'))) {
  const source=read(core,file);
  for(const dependency of imports(source)) assert.ok(dependency.startsWith('coil.')||dependency.startsWith('experiments.parser-generator.'), `${file}: language dependency ${dependency}`);
  if(file!=='demo.coil')assert.ok(!parse(source).some(n=>head(n)==='extern'), `${file}: foreign recognition implementation`);
}
console.log('all generic compiler modules are independent of the TSX frontend and foreign recognizers');
assert.ok(!existsSync(new URL('parser.coil',frontend)),'retired partial parser must not remain a second syntax implementation');
assert.ok(!existsSync(new URL('raw_identifier_grammar.coil',frontend)),'duplicate generated Unicode grammar must not remain');
const grammar=read(frontend,'tsx_grammar.coil');
const forbidden=new Set(['defn','defn*','let','let*','loop','while','store!','set!','p/index','p/load']);
function closedQuotes(node,depth=0){
  if(node.kind==='quasiquote'||node.kind==='quote'){closedQuotes(node.children[0],depth+1);return;}
  if(node.kind==='unquote'||node.kind==='splice'){closedQuotes(node.children[0],Math.max(0,depth-1));return;}
  if(depth&&node.kind==='list')assert.ok(!forbidden.has(head(node)),`grammar emits native ${head(node)} at byte ${node.start}`);
  node.children?.forEach(n=>closedQuotes(n,depth));
}
parse(grammar).forEach(n=>closedQuotes(n));
assert.ok(!/\(\.source\b|\(extern\b/.test(grammar),'grammar must not inspect a runtime source pointer or call foreign recognition');
for(const file of readdirSync(frontend).filter(f=>f.endsWith('_rules.coil'))){
  const source=read(frontend,file);
  assert.ok(imports(source).includes('experiments.react-hir-frontend.tsx-grammar'),`${file}: rules must forward to the authoritative grammar`);
  const walk=n=>{assert.ok(!['lit','seq','choice','many','utf8-range'].includes(head(n)),`${file}: duplicate grammar data`);n.children?.forEach(walk);};
  parse(source).forEach(walk);
}
const spec=parse(read(frontend,'frontend_spec.coil'));
assert.deepEqual(spec.map(head),['module','import'],'former specification must only reexport the unified grammar');
const compiler=read(core,'program.coil');
assert.ok(!/\.events\b|\.event-index\b|\.event-count\b/.test(compiler),'rule compiler must use logical cursor capabilities');
for(const legacy of ['compile-source-match','compile-arrow-lookahead','compile-class-field','compile-for-kind-lookahead','compile-precedence-expression','compile-structured-type-parser'])assert.ok(!compiler.includes(legacy),`native language adapter survived: ${legacy}`);
const productionCompiler=parse(compiler).find(n=>n.children?.[1]?.text==='compile-production-body');
const kinds=[];function collect(n){if(head(n)==='generator-form?'&&n.children[1]?.text==='production')kinds.push(JSON.parse(n.children[2].text));n.children?.forEach(collect);}collect(productionCompiler);
assert.deepEqual(kinds,['observation-source','entry-rule','attributed-rule','lexical-family']);
for(const file of ['lexical.coil','structural.coil','frontend.coil']){
  const source=read(frontend,file);
  assert.ok(!/\(cast u8 [1-9][0-9]*\)/.test(source),`${file}: hidden scanner byte policy`);
}
assert.ok(read(frontend,'lexical.coil').includes('(generate-scanner'),'scanner transitions must be compiled from the grammar');
assert.ok(read(frontend,'structural.coil').includes('(tsx/scanner-classes)'),'scanner classes must come from the grammar');
assert.ok(read(frontend,'frontend.coil').includes('(generate-projection'),'scanner visibility and word boundaries must come from the grammar');
for(const file of ['ast_output.coil','hir_output.coil']){
  const source=read(frontend,file);
  assert.ok(!/\(output-role parse-/.test(source),`${file}: construction action invokes recognition`);
  assert.ok(!/\(action (function-definition|with-template|with-list|with-fast-number)\b/.test(source),`${file}: parser continuation in output policy`);
  assert.ok(!/\[state start advance\]/.test(source),`${file}: empty statement must consume in the grammar`);
}
console.log('TSX grammar, lexical states, class graph, and scanner projection have one authoritative data file');
console.log(`grammar: ${fileURLToPath(new URL('tsx_grammar.coil',frontend))}`);
