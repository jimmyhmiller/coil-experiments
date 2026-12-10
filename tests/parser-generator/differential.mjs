import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

const binary = resolve(process.argv[2] || 'target/parser-generator-demo');
function parse(mode, text) {
  const result = spawnSync(binary, [mode, text], { encoding: 'utf8', timeout: 10_000, maxBuffer: 8 * 1024 * 1024 });
  assert.ifError(result.error);
  assert.equal(result.signal, null, `${mode}: signal on ${JSON.stringify(text)}`);
  assert.ok(result.status === 0 || result.status === 1, `${mode}: resource/driver error ${result.status}\n${result.stdout}\n${result.stderr}`);
  const tree = JSON.parse(result.stdout);
  assert.equal(tree.ok, result.status === 0);
  if (tree.ok) {
    assert.equal(tree.consumed, Buffer.byteLength(text));
    assert.equal(tree.nodes[0][3], tree.nodes.length);
    for (let i = 0; i < tree.nodes.length; i++) {
      const [, start, end, next] = tree.nodes[i];
      assert.ok(0 <= start && start <= end && end <= tree.consumed);
      assert.ok(i < next && next <= tree.nodes.length);
      for (let child = i + 1; child < next; child = tree.nodes[child][3]) {
        assert.ok(tree.nodes[child][1] >= start && tree.nodes[child][2] <= end);
        assert.ok(tree.nodes[child][3] <= next);
      }
    }
  } else {
    assert.equal(tree.error, 1);
    assert.deepEqual(tree.nodes, []);
    assert.ok(tree.offset >= 0 && tree.offset <= Buffer.byteLength(text));
  }
  return tree;
}
let seed = 0x12345678;
function random(n) { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed % n; }
function value(depth = 0) {
  switch (random(depth < 3 ? 7 : 5)) {
    case 0: return null;
    case 1: return random(2) === 0;
    case 2: return (random(100000) - 50000) / 100;
    case 3: return ['a"b\\c\n\t', '😄 café', '', '\u0001', 'symbols {}[],'][random(5)];
    case 4: return random(1000);
    case 5: return Array.from({ length: random(5) }, () => value(depth + 1));
    default: return Object.fromEntries(Array.from({ length: random(5) }, (_, i) => [`key${i}`, value(depth + 1)]));
  }
}
const jsonCases = new Set([
  '', 'null', 'true', 'false', '0', '-0', '0.1', '1e+2', '1e-2', '1E2',
  '01', '+1', '.1', '1.', '1e', '1e+', '[1,]', '{"a":}', '{"a":1,}',
  '"\\uD800"', '"\\uDC00"', '"\\uD800\\uDC00"', '"\\x00"',
  '"a\nb"', '"a\tb"', '"\\uZZZZ"', 'true false', '[/* comment */]',
]);
for (let i = 0; i < 150; i++) {
  const text = JSON.stringify(value(), null, random(2) ? 2 : undefined);
  jsonCases.add(text);
  if (text.length) {
    const at = random(text.length);
    jsonCases.add(text.slice(0, at) + text.slice(at + 1));
    jsonCases.add(text.slice(0, at) + '#' + text.slice(at));
  }
}
for (const text of jsonCases) {
  let accepted;
  try { JSON.parse(text); accepted = true; } catch { accepted = false; }
  assert.equal(parse('json', text).ok, accepted, `JSON differential: ${JSON.stringify(text)}`);
}

// Independent Pratt reference used only in this test harness. The generated
// parser instead uses a declarative hierarchy of PEG rules.
function referenceExpression(text) {
  const tokens = [];
  const re = /\s+|[0-9]+(?:\.[0-9]+)?|[A-Za-z_][A-Za-z_0-9]*|[+\-*/^(),]/gy;
  let at = 0;
  while (at < text.length) {
    re.lastIndex = at;
    const token = re.exec(text);
    if (!token) throw Error('invalid token');
    if (!/^\s+$/.test(token[0])) tokens.push(token[0]);
    at = re.lastIndex;
  }
  let cursor = 0;
  const take = () => tokens[cursor++];
  const require = token => { if (take() !== token) throw Error(`expected ${token}`); };
  function expression(min = 0) {
    let lhs;
    const token = take();
    if (token === '+' || token === '-') lhs = ['unary', token, expression(30)];
    else if (token === '(') { lhs = expression(); require(')'); }
    else if (token && /^[0-9]/.test(token)) lhs = ['number', Number(token)];
    else if (token && /^[A-Za-z_]/.test(token)) lhs = ['identifier', token];
    else throw Error('expected operand');
    while (true) {
      const op = tokens[cursor];
      if (op === '(' && 50 >= min) {
        take(); const args = [];
        if (tokens[cursor] !== ')') {
          args.push(expression());
          while (tokens[cursor] === ',') { take(); args.push(expression()); }
        }
        require(')'); lhs = ['call', lhs, args]; continue;
      }
      const bp = { '+': 10, '-': 10, '*': 20, '/': 20, '^': 40 }[op];
      if (bp === undefined || bp < min) break;
      take(); lhs = ['binary', op, lhs, expression(op === '^' ? bp : bp + 1)];
    }
    return lhs;
  }
  const result = expression();
  if (cursor !== tokens.length) throw Error('trailing tokens');
  return result;
}
function generatedExpression(text, tree) {
  const source = Buffer.from(text);
  function children(index) {
    const answer = [];
    for (let child = index + 1; child < tree.nodes[index][3]; child = tree.nodes[child][3]) {
      if (tree.nodes[child][0] !== 14) answer.push(child); // ws
    }
    return answer;
  }
  function spelling(index) { const [, a, b] = tree.nodes[index]; return source.subarray(a, b).toString().trim(); }
  function visit(index) {
    const [rule] = tree.nodes[index];
    const parts = children(index);
    switch (rule) {
      case 0: case 10: return visit(parts[0]); // document / atom
      case 1: case 3: {
        let result = visit(parts[0]);
        for (let i = 1; i < parts.length; i += 2) result = ['binary', spelling(parts[i]), result, visit(parts[i + 1])];
        return result;
      }
      case 5: return parts.length === 1 ? visit(parts[0]) : ['unary', spelling(parts[0]), visit(parts[1])];
      case 7: return parts.length === 1 ? visit(parts[0]) : ['binary', '^', visit(parts[0]), visit(parts[1])];
      case 8: {
        let result = visit(parts[0]);
        for (const call of parts.slice(1)) result = ['call', result, children(call).map(visit)];
        return result;
      }
      case 11: return ['number', Number(spelling(index))];
      case 12: return ['identifier', spelling(index)];
      default: throw Error(`unexpected rule ${rule}`);
    }
  }
  return visit(0);
}
function expression(depth = 0) {
  if (depth > 3) return ['12', 'x', '3.25'][random(3)];
  switch (random(5)) {
    case 0: return `(${expression(depth + 1)})`;
    case 1: return `${random(2) ? '-' : '+'}${expression(depth + 1)}`;
    case 2: return `f(${expression(depth + 1)}, ${expression(depth + 1)})`;
    default: return `${expression(depth + 1)} ${['+', '-', '*', '/', '^'][random(5)]} ${expression(depth + 1)}`;
  }
}
const expressionCases = new Set(['-2^2', '2^3^4', '2^-3^2', '1+2*3', 'f(1)(2)', 'a/-b', 'f()', '', '1+', '(1', 'f(1,)', '1 2', '.', '1.']);
for (let i = 0; i < 100; i++) {
  const text = expression(); expressionCases.add(text); expressionCases.add(text + ')');
}
for (const text of expressionCases) {
  let reference;
  try { reference = referenceExpression(text); } catch { reference = null; }
  const actual = parse('expression', text);
  assert.equal(actual.ok, reference !== null, `expression recognition: ${JSON.stringify(text)}`);
  if (actual.ok) assert.deepEqual(generatedExpression(text, actual), reference, `expression AST: ${text}`);
}
console.log(`${jsonCases.size} JSON recognition comparisons with JSON.parse`);
console.log(`${expressionCases.size} expression recognition comparisons; accepted ASTs match independent Pratt parser`);

function generatedConfig(text, tree) {
  const source = Buffer.from(text);
  const span = i => source.subarray(tree.nodes[i][1], tree.nodes[i][2]).toString();
  function children(i) {
    const nodes = [];
    for (let child = i + 1; child < tree.nodes[i][3]; child = tree.nodes[child][3]) nodes.push(child);
    return nodes;
  }
  function decode(i) {
    const rule = tree.nodes[i][0];
    if (rule === 5) return decode(children(i)[0]); // value wrapper
    if (rule === 6) return JSON.parse(span(i));
    if (rule === 7) return span(i) === 'true';
    if (rule === 8) return Number(span(i));
    if (rule === 9) return children(i).filter(child => tree.nodes[child][0] === 5).map(decode);
    throw Error(`unexpected configuration value rule ${rule}`);
  }
  return children(0).filter(i => [1, 2].includes(tree.nodes[i][0])).map(i => {
    const parts = children(i);
    const key = span(parts.find(child => tree.nodes[child][0] === 3));
    if (tree.nodes[i][0] === 1) return ['section', key];
    return ['entry', key, decode(parts.find(child => tree.nodes[child][0] === 5))];
  });
}
function configValue(depth = 0) {
  switch (random(depth < 2 ? 4 : 3)) {
    case 0: return random(2000) - 1000;
    case 1: return random(2) === 0;
    case 2: return ['hello', 'quote " slash \\', 'new\nline\ttab', 'café 😄'][random(4)];
    default: return Array.from({ length: random(4) }, () => configValue(depth + 1));
  }
}
for (let i = 0; i < 80; i++) {
  const section = `server${i}.http`;
  const entries = Array.from({ length: 1 + random(6) }, (_, k) => [`key${k}`, configValue()]);
  const newline = ['\n', '\r\n', '\r'][random(3)];
  const text = ['# generated configuration', `[ ${section} ]`,
    ...entries.map(([key, value]) => `${key} = ${JSON.stringify(value)} # setting`)].join(newline) + newline;
  const tree = parse('config', text);
  assert.ok(tree.ok, `generated configuration: ${text}`);
  assert.deepEqual(generatedConfig(text, tree), [['section', section], ...entries.map(([key, value]) => ['entry', key, value])]);
}
for (const text of ['a=trueish', 'a=1 b=2', '[unfinished', 'a=[1,]', 'a="unfinished', 'a=12.5', 'a=null', 'a=']) {
  assert.equal(parse('config', text).ok, false, `invalid configuration: ${text}`);
}
console.log('80 generated configurations reconstruct their exact section/key/value data; 8 malformed configurations reject');
