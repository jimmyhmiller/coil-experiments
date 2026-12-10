// Development-only diagnosis of raw compiler dump differences. This never changes
// the byte-exact pipeline gate or its failure count.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,readdirSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {createHash} from 'node:crypto';
const identifierParents=new Set(['var','bind','param','func','call']);
const lex=text=>{
 const tokens=text.match(/\s+|"(?:\\.|[^"\\])*"|[()[\]]|[^\s()[\]"]+/g)||[];
 assert.equal(tokens.join(''),text,'dump must tokenize completely');return tokens;
};
function bijection(){const forward=new Map(),backward=new Map();return {forward,accept(a,b){if(forward.has(a))return forward.get(a)===b;if(backward.has(b))return false;forward.set(a,b);backward.set(b,a);return true;}};}
export function analyze(reference,candidate){
 const a=lex(reference),b=lex(candidate),scopes=bijection(),contexts=bijection(),nodeAnchors=bijection(),stack=[];
 if(a.length!==b.length)return {onlyIdentityDifferences:false,reason:'different token count'};
 let changed=0;
 for(let i=0;i<a.length;i++){
  const x=a[i],y=b[i],parent=stack.at(-1);
  if(/^\s+$/.test(x)){if(x!==y)return {onlyIdentityDifferences:false,reason:'whitespace differs',token:i};continue;}
  if(x==='('||x==='['){if(x!==y)return {onlyIdentityDifferences:false,reason:'structure differs',token:i};if(parent)parent.index++;stack.push({open:x,head:null,index:0});continue;}
  if(x===')'||x===']'){if(x!==y||!parent||(parent.open==='(')!==(x===')'))return {onlyIdentityDifferences:false,reason:'invalid/different structure',token:i};stack.pop();continue;}
  let allowed=false;
  const sx=x.match(/^(.*@-?\d+:-?\d+:-?\d+:)(-?\d+)$/),sy=y.match(/^(.*@-?\d+:-?\d+:-?\d+:)(-?\d+)$/);
  if(sx&&sy&&sx[1]===sy[1]){
   if(Number(sx[2])>0&&Number(sy[2])>0)allowed=contexts.accept(sx[2],sy[2]);
   else allowed=sx[2]===sy[2];
  }else if((parent?.open==='('&&parent.index===1&&identifierParents.has(parent.head))||
    (parent?.open==='['&&stack.at(-2)?.head==='arm'&&stack.at(-2)?.index===3)){
   const nx=x.match(/^"\$scope(\d+)@([^"\\]*)"$/),ny=y.match(/^"\$scope(\d+)@([^"\\]*)"$/);
   if(nx&&ny&&nx[2]===ny[2])allowed=scopes.accept(nx[1],ny[1]);
   else {
    const bx=x.match(/^"\$borrow\.temp\.(\d+)(\.\d+(?:\.slot)?)"$/),by=y.match(/^"\$borrow\.temp\.(\d+)(\.\d+(?:\.slot)?)"$/);
    if(bx&&by&&bx[2]===by[2])allowed=nodeAnchors.accept(bx[1],by[1]);
    else {
     const ox=x.match(/^"(\$overwrite\.(?:place|value)\.)(\d+)"$/),oy=y.match(/^"(\$overwrite\.(?:place|value)\.)(\d+)"$/);
     if(ox&&oy&&ox[1]===oy[1])allowed=nodeAnchors.accept(ox[2],oy[2]);else allowed=x===y;
    }
   }
  }else allowed=x===y;
  if(!allowed)return {onlyIdentityDifferences:false,reason:'unexplained token or inconsistent identity mapping',token:i,reference:x,candidate:y,parent};
  if(x!==y)changed++;
  if(parent){if(parent.open==='('&&parent.index===0)parent.head=x.replace(/@-?\d+:-?\d+:-?\d+:-?\d+$/,'');parent.index++;}
 }
 if(stack.length)return {onlyIdentityDifferences:false,reason:'unclosed structure'};
 return {onlyIdentityDifferences:true,changedTokens:changed,scopeIdentities:scopes.forward.size,contextIdentities:contexts.forward.size,generatedNodeIdentities:nodeAnchors.forward.size};
}
function selfTest(){
 const a='(func "f" [] [(param "$scope1@x" (int 64 1))] [(var@1:2:3:4 "$scope1@x") (str@1:2:3:0 "$scope1@literal")])';
 const b='(func "f" [] [(param "$scope9@x" (int 64 1))] [(var@1:2:3:8 "$scope9@x") (str@1:2:3:0 "$scope1@literal")])';
 assert.ok(analyze(a,b).onlyIdentityDifferences);
 for(const changed of [b.replace('(int 64 1)','(int 32 1)'),b.replace('"$scope1@literal"','"$scope9@literal"'),b.replace('(var@1:2:3:8 "$scope9@x")','(var@1:2:3:8 "$scope10@x")'),b.replace('str@1:2:3:0','str@1:2:3:9'),b+' '])assert.equal(analyze(a,changed).onlyIdentityDifferences,false);
 assert.equal(analyze('(do@1:2:3:4 (var@1:2:3:5 "x"))','(do@1:2:3:8 (var@1:2:3:8 "x"))').onlyIdentityDifferences,false);
 assert.equal(analyze('(do','(do').onlyIdentityDifferences,false);
 assert.ok(analyze('(arm "V" ["$scope1@x"] (var@1:2:3:0 "$scope1@x"))','(arm "V" ["$scope2@x"] (var@1:2:3:0 "$scope2@x"))').onlyIdentityDifferences);
 assert.ok(analyze('(bind "$borrow.temp.1.0.slot" 0 (var@1:2:3:0 "$borrow.temp.1.0"))','(bind "$borrow.temp.9.0.slot" 0 (var@1:2:3:0 "$borrow.temp.9.0"))').onlyIdentityDifferences);
 assert.equal(analyze('(estr@1:2:3:0 "$borrow.temp.1.0")','(estr@1:2:3:0 "$borrow.temp.9.0")').onlyIdentityDifferences,false);
 assert.ok(analyze('(bind "$overwrite.place.1" 0 (var@1:2:3:0 "$overwrite.place.1"))','(bind "$overwrite.place.9" 0 (var@1:2:3:0 "$overwrite.place.9"))').onlyIdentityDifferences);
 assert.equal(analyze('(estr@1:2:3:0 "$overwrite.place.1")','(estr@1:2:3:0 "$overwrite.place.9")').onlyIdentityDifferences,false);
 assert.equal(analyze('(some ["$scope1@literal"])','(some ["$scope2@literal"])').onlyIdentityDifferences,false);
 console.log('Identity diagnosis preserves literal strings, types, whitespace, authored context, identity distinction and structure');
}
if(process.argv[2]==='--self-test')selfTest();
else if(process.argv[2]){
 const [directory,output]=process.argv.slice(2);assert.ok(output);
 const files=[];function visit(dir){for(const e of readdirSync(dir,{withFileTypes:true})){const f=join(dir,e.name);if(e.isDirectory())visit(f);else if(f.endsWith('.reference.txt'))files.push(f);}}visit(directory);
 const hash=text=>createHash('sha256').update(text).digest('hex');
 const cases=files.sort().map(file=>{const reference=readFileSync(file,'utf8'),candidate=readFileSync(file.replace(/\.reference\.txt$/,'.candidate.txt'),'utf8');return {file:resolve(file),referenceHash:hash(reference),candidateHash:hash(candidate),...analyze(reference,candidate)};});
 const report={purpose:'Supplementary identity diagnosis; the raw byte-exact pipeline gate remains failed/inconclusive',cases,unexplained:cases.filter(c=>!c.onlyIdentityDifferences)};
 writeFileSync(output,JSON.stringify(report,null,2)+'\n');console.log(`${cases.length} raw mismatch pairs; ${report.unexplained.length} not explained by consistent identity renaming`);if(report.unexplained.length)process.exitCode=1;
}
