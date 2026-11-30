import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import test from 'node:test';
const cli=new URL('../dist/cli.js',import.meta.url).pathname;
const fixture='class Receiving\nclass Shipping\nReceiving --> Shipping : Reserve loading space';
const run=(args,input=fixture,env={})=>spawnSync(process.execPath,[cli,...args],{
  input,encoding:'utf8',env:{...process.env,GRAPHVIZ_DOT:undefined,...env},maxBuffer:4_000_000,
});

test('command aliases choose the bundled provider or preserve explicit layout',()=>{
  const check=run(['-testdot','-graphvizdot','vizjs','--json']);
  assert.equal(check.status,0,check.stderr);
  assert.equal(JSON.parse(check.stdout).kind,'wasm');
  const compact=run(['compile','-','-graphvizdot','vizjs'],'!pragma layout elk\n'+fixture);
  assert.equal(compact.status,0,compact.stderr);
  assert.equal(JSON.parse(compact.stdout).layoutOptions.engine,'elk');
  const input={type:'class',nodes:[{kind:'class',id:'Receiving'}]};
  for(const explicit of [false,true]){
    const result=run(['compile','-','--dot-path','vizjs'],JSON.stringify(explicit?{...input,layoutOptions:{engine:'elk'}}:input));
    assert.equal(result.status,0,result.stderr);
    assert.equal(JSON.parse(result.stdout).layoutOptions.engine,explicit?'elk':'graphviz');
  }
});

test('native rendering uses a real dot and exposes availability fallback',{skip:!existsSync('/usr/bin/dot')},()=>{
  const success=run(['render','-','--renderer','excalidraw'],fixture,{GRAPHVIZ_DOT:'/usr/bin/dot'});
  assert.equal(success.status,0,success.stderr);assert.match(success.stdout,/Reserve loading space/);
  const missing='/no-graphviz-directory/dot';
  const alternative=run(['render','-','--dot-path',missing]);
  assert.equal(alternative.status,0,alternative.stderr);assert.match(alternative.stderr,/Graphviz program.*is unavailable/);
  const strict=run(['render','-','--dot-path',missing,'--strict-graphviz','--json']);
  assert.equal(strict.status,1);assert.match(strict.stderr+strict.stdout,/graphviz-executable/);
});
