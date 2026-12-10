// Repository development tooling. Compile an immutable captured revision while
// migration continues in the working tree; this is not part of the parser.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {resolve,dirname,join} from 'node:path';
import {createHash} from 'node:crypto';
const [manifestArg,destinationArg,...extraInputs]=process.argv.slice(2);
assert.ok(manifestArg&&destinationArg,'usage: freeze-frontend-build.mjs SOURCE_MANIFEST DESTINATION [EXTRA_INPUT ...]');
const root=process.cwd(),destination=resolve(destinationArg),manifestText=readFileSync(manifestArg),manifest=JSON.parse(manifestText);
assert.ok(!existsSync(destination),'snapshot destination already exists');
const hash=bytes=>createHash('sha256').update(bytes).digest('hex');
const inputs={};
// Read and verify every source before creating the snapshot.
for(const [path,expected] of Object.entries(manifest)){
 assert.ok(path.startsWith('src/experiments/parser-generator/')||path.startsWith('src/experiments/react-hir-frontend/'));
 assert.ok(!path.split('/').includes('..'));
 const bytes=readFileSync(resolve(root,path));assert.equal(hash(bytes),expected,`source changed: ${path}`);inputs[path]=bytes;
}
for(const path of ['benchmarks/react-ast-check.coil','benchmarks/react-hir-check.coil',...extraInputs]){
 assert.ok(!path.startsWith('/')&&!path.split('/').includes('..'));inputs[path]=readFileSync(path);
}
inputs['Coil.actual.toml']=readFileSync('Coil.toml');
inputs['Coil.toml']=Buffer.from('[workspace]\nname="experiments"\nmembers=["src/experiments/parser-generator","src/experiments/react-hir-frontend"]\n');
inputs['source-manifest.json']=manifestText;
mkdirSync(dirname(destination),{recursive:true});mkdirSync(destination);
const snapshotManifest={};
for(const [path,bytes] of Object.entries(inputs)){
 const output=join(destination,path);mkdirSync(dirname(output),{recursive:true});writeFileSync(output,bytes);snapshotManifest[path]=hash(bytes);
}
writeFileSync(join(destination,'snapshot-manifest.json'),JSON.stringify(snapshotManifest,null,2)+'\n');
writeFileSync(join(destination,'snapshot.json'),JSON.stringify({sourceRoot:root,sourceManifest:resolve(manifestArg),sourceFiles:Object.keys(manifest).length,inputFiles:Object.keys(inputs).length,workspace:'explicit minimal workspace containing only the two parser packages',snapshotManifestHash:hash(Buffer.from(JSON.stringify(snapshotManifest,null,2)+'\n'))},null,2)+'\n');
console.log(JSON.stringify({snapshot:destination,sourceFiles:Object.keys(manifest).length,inputFiles:Object.keys(inputs).length}));
