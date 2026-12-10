// Compile-only independent checks for completion after different final tokens.
// No source is executed, and no old-parser diagnostic is treated as an oracle.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { tmpdir } from 'node:os';
import { createHash } from 'node:crypto';
const [ast, hir, output] = process.argv.slice(2);
assert.ok(ast && hir && output, 'usage: source-end-integration.mjs AST_CHECK HIR_CHECK REPORT.json');
const checkers = { ast: resolve(ast), hir: resolve(hir) };
const prefixes = ['', ';', 'value;', '{}', 'const x=1;', 'let x;', 'debugger;',
 'function f() {}', 'class C {}', 'const r=/x/;', 'const t=`x`;', 'const f=()=>{};'];
const suffixes = ['/*', '/*x', '/**', '/*x*/', '//x', '//x\n/*', '//x\u2028/*',
 '//x\u2028', '/*x\u2028y*/', '/*\0*/', '//\0', '/*/*/', '/*x*/ /*', ' \t\r\n'];
const report = { fullMigrationComplete: false, nodeVersion: process.version,
 checkerHashes: Object.fromEntries(Object.entries(checkers).map(([name, file]) =>
  [name, createHash('sha256').update(readFileSync(file)).digest('hex')])), cases: [], differences: [] };
const directory = mkdtempSync(join(tmpdir(), 'coil-source-end-'));
try {
 for (const prefix of prefixes) for (const suffix of suffixes) {
  const source = prefix + suffix;
  let expected = true;
  try { new Function('"use strict";\n' + source); }
  catch (error) { assert.ok(error instanceof SyntaxError); expected = false; }
  const file = join(directory, 'source.js');
  writeFileSync(file, source);
  const entry = { source, nodeAccepts: expected, outputs: {} };
  for (const [backend, checker] of Object.entries(checkers)) {
   const result = spawnSync(checker, [file], { encoding: 'utf8', timeout: 15000, maxBuffer: 1024 * 1024 });
   assert.ifError(result.error);
   assert.equal(result.signal, null);
   assert.ok(result.status === 0 || result.status === 1);
   entry.outputs[backend] = { status: result.status, stdout: result.stdout, stderr: result.stderr };
   if ((result.status === 0) !== expected) report.differences.push({ source, backend, expected, actual: result.status === 0 });
  }
  report.cases.push(entry);
 }
 writeFileSync(output, JSON.stringify(report, null, 2) + '\n');
 assert.equal(report.differences.length, 0, JSON.stringify(report.differences));
 console.log(`${report.cases.length} independent source-completion probes agree for AST and HIR`);
} finally { rmSync(directory, { recursive: true, force: true }); }
