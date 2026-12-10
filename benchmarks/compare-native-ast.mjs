#!/usr/bin/env node
// Development benchmark: full source -> materialized native AST, no JSON or semantics.
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdirSync, readdirSync, existsSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { cpus, platform, arch } from 'node:os';
import { createHash } from 'node:crypto';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
process.chdir(root);
const dir = resolve('target/native-ast-comparison'); mkdirSync(dir, {recursive:true});
const run = (exe,args=[],options={}) => execFileSync(exe,args,{encoding:'utf8',stdio:['ignore','pipe','inherit'],...options});
const native = resolve(dir,'native-ast');
const checker = resolve(dir,'ast-check');
const cargoTarget = resolve(process.env.CARGO_TARGET_DIR || 'target/oxc-parser-benchmark');
const rustFlags = process.env.RUSTFLAGS || '';
const buildEnvironment = {...process.env,CARGO_TARGET_DIR:cargoTarget,RUSTFLAGS:rustFlags};
const oxc = resolve(cargoTarget,'release/react-hir-oxc-parser-benchmark');
const oxcRoot = process.env.OXC_DIR || resolve(process.env.HOME,'Documents/Code/open-source/oxc');
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const frontendDirs = ['src/experiments/react-hir-frontend', 'src/experiments/parser-generator'];
const frontendHash = hash(Buffer.concat(frontendDirs.flatMap(dir =>
  readdirSync(resolve(dir), {recursive:true}).filter(f => f.endsWith('.coil')).sort().flatMap(f =>
    [Buffer.from(`${dir}/${f}\0`), readFileSync(resolve(dir, f)), Buffer.from('\0')]))));
const compiler = process.env.COIL_COMPILER || 'coil';
const compilerPath = compiler.includes('/') ? resolve(compiler) : run('which',[compiler]).trim();
const compilerHash = hash(readFileSync(compilerPath));
const benchmarkHash = hash(Buffer.concat(["benchmarks/react-native-ast.coil","benchmarks/benchmark_barrier.c","benchmarks/oxc-parser-benchmark/src/main.rs","benchmarks/run-oxc-parser-comparison.sh","benchmarks/compare-native-ast.mjs","benchmarks/react-ast-check.coil"].map(file=>readFileSync(resolve(file)))));
const oxcRevision = run("git",["-C",oxcRoot,"rev-parse","HEAD"]).trim();
const oxcPatchHash = hash(run("git",["-C",oxcRoot,"diff","--binary","HEAD","--","crates","Cargo.toml","Cargo.lock"]));
const manifestPath = resolve(dir,'build.json');
const proof = () => ({frontendHash,compilerHash,benchmarkHash,oxcRevision,oxcPatchHash,rustFlags,nativeBinaryHash:hash(readFileSync(native)),checkerBinaryHash:hash(readFileSync(checker)),oxcBinaryHash:hash(readFileSync(oxc))});
if (!process.argv.includes('--no-build')) {
  const barrier = resolve(dir,'benchmark-barrier.o');
  run('cc',['-O3','-c','benchmarks/benchmark_barrier.c','-o',barrier]);
  run(compiler,['build','benchmarks/react-native-ast.coil','--release','--link-flag',barrier,'-o',native]);
  // This checker is never timed; optimize only the benchmark executable.
  run(compiler,['build','benchmarks/react-ast-check.coil','-o',checker]);
  run('sh',['benchmarks/run-oxc-parser-comparison.sh','--ast-only'],{env:buildEnvironment});
  if (hash(readFileSync(compilerPath)) !== compilerHash) throw Error('Coil compiler changed during the build; rerun with a stable toolchain');
  writeFileSync(manifestPath,JSON.stringify(proof(),null,2)+'\n');
} else {
  if (!existsSync(manifestPath) || ![native,checker,oxc].every(path=>existsSync(path))) throw Error('No build manifest; run once without --no-build');
  if (JSON.stringify(JSON.parse(readFileSync(manifestPath,'utf8'))) !== JSON.stringify(proof())) throw Error('Sources, compiler, or benchmark binaries changed; rebuild without --no-build');
}
const patterns = {
 js: '{ function compute(input) { let x = input + 10; while (x > 0) { x = x - 1; } if (x === 0) { return foo.state({value: [x, input]}); } else { return bar(input); } } }\n',
 ts: '{ function compute<T>(input: T, count: number): T { let x: number = count + 10; while (x > 0) { x = x - 1; } if (x === 0) { return input; } else { return input; } } }\n',
 tsx: '{ function View(input: Props) { const count: number = input.count + 10; return <Panel count={count}><Label text="value" />{input.children}</Panel>; } }\n',
};
const samples = Number(process.env.AST_BENCH_SAMPLES || 7);
if (!Number.isInteger(samples) || samples < 3) throw Error('at least three samples required');
const minimumSpeedup = Number(process.env.AST_BENCH_MIN_SPEEDUP || 1.5);
if (!Number.isFinite(minimumSpeedup) || minimumSpeedup <= 0) throw Error('invalid minimum speedup');
const result = {minimumSpeedup,rustc:run("rustc",["--version"]).trim(),rustFlags,compilerHash,benchmarkHash,oxcPatchHash,frontendHash, nativeBinaryHash:hash(readFileSync(native)),oxcBinaryHash:hash(readFileSync(oxc)),oxcWorktree:run('git',['-C',oxcRoot,'status','--porcelain']).trim(),flags:{checker:"coil build (default profile); untimed correctness oracle",coil:"coil build --release; C timing/observation helper linked with --link-flag",oxc:"cargo --release; opt-level=3,lto=fat,codegen-units=1,panic=abort"},date:new Date().toISOString(), cpu:cpus()[0].model, platform:platform(), arch:arch(), coil:run(compiler,['--version']).trim(), oxc:run('git',['-C',oxcRoot,'rev-parse','HEAD']).trim(), rounds:1000,warmups:20,samples, cases:[]};
for (const [mode,pattern] of Object.entries(patterns)) {
  const source=pattern.repeat(1000), file=resolve(dir,`fixture.${mode}`); writeFileSync(file,source);
  const checked = run(checker,[file]).match(/ok nodes=(\d+) bytes=(\d+)/);
  if (!checked || Number(checked[2]) !== Buffer.byteLength(source) || BigInt(checked[1]) === 0n) throw Error("independent AST checker failed");
  const expectedChecksum = BigInt(checked[1]) * 1000n;
  const expectedJson = Buffer.from(run(checker,[file,'--json'],{timeout:30000,maxBuffer:256*1024*1024}).trimEnd());
  let expectedTreeHash = 2166136261;
  for (const byte of expectedJson) expectedTreeHash = Math.imul(expectedTreeHash ^ byte,16777619) >>> 0;
  const timings={coil:[],oxc:[]};
  for(let i=0;i<samples;i++) for(const who of (i%2 ? ['oxc','coil'] : ['coil','oxc'])) {
    const output=who==='coil' ? run(native,[file],{timeout:30000}) : run(oxc,['--ast-only','--source-type',mode,'--file',file],{timeout:30000});
    const match=output.match(/size=(\d+) rounds=(\d+) ns=(\d+)/);
    if(!match || Number(match[1])!==Buffer.byteLength(source) || Number(match[2])!==1000) throw Error(output);
    if (who === "coil") {
      const checksum = output.match(/checksum=(\d+)/);
      if (!checksum || BigInt(checksum[1]) !== expectedChecksum) throw Error(`AST checksum mismatch for ${mode}: ${output.trim()}`);
      const tree = output.match(/json-bytes=(\d+) tree-hash=(\d+)/);
      if (!tree || Number(tree[1]) !== expectedJson.length || Number(tree[2]) !== expectedTreeHash) throw Error(`AST tree validation mismatch for ${mode}: ${output.trim()}`);
    }
    timings[who].push(Number(match[3]));
  }
  const median=xs=>[...xs].sort((a,b)=>a-b)[Math.floor(xs.length/2)];
  const throughput=Object.fromEntries(Object.entries(timings).map(([who,ns])=>[who,Buffer.byteLength(source)*1000/median(ns)]));
  const entry={mode,expectedChecksum:expectedChecksum.toString(),expectedTreeHash,expectedJsonBytes:expectedJson.length,bytes:Buffer.byteLength(source),sha256:createHash('sha256').update(source).digest('hex'),nanoseconds:timings,GBps:throughput,speedup:throughput.coil/throughput.oxc};
  result.cases.push(entry);
  console.log(`${mode}: Coil ${throughput.coil.toFixed(3)} GB/s, Oxc ${throughput.oxc.toFixed(3)} GB/s, ratio ${entry.speedup.toFixed(3)}`);
}
writeFileSync(resolve(dir,'results.json'),JSON.stringify(result,null,2)+'\n');
console.log(`Full samples: ${resolve(dir,'results.json')}`);
const passed = result.cases.every(entry=>entry.speedup >= minimumSpeedup);
console.log(`Target ${minimumSpeedup.toFixed(2)}x on every case: ${passed ? 'PASS' : 'FAIL'}`);
if (!passed) process.exitCode = 1;
