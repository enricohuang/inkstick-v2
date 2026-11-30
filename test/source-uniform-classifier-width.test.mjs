import assert from 'node:assert/strict';
import test from 'node:test';
import { compileText,compileTextAsync,createMemoryIncludeResolver,layoutGraph,parseDiagram } from '@inkstick/core';
const body='class Gate\ninterface "Warehouse Storage Ledger" as Ledger\nGate ..|> Ledger';

test('the final global width setting reaches the canonical measurement',async()=>{
  const include=createMemoryIncludeResolver({'width.iuml':'skinparam sameClassWidth TRUE'});
  const result=await compileTextAsync('skinparam sameClassWidth false\n!include width.iuml\n'+body,{include});
  assert.ok(result.ok,JSON.stringify(result.diagnostics));
  assert.equal(result.input.layoutOptions.uniformClassifierWidth,true);
  assert.equal(result.sourceMap['layoutOptions.uniformClassifierWidth'].file,'width.iuml');
  const [one,two]=(await layoutGraph(parseDiagram(result.input))).nodes;
  assert.equal(one.width,two.width);
});

test('qualified widths have no effect and quoted booleans warn with the false fallback',()=>{
  const result=compileText('skinparam sameClassWidth "true"\nskinparam sameClassWidth<<Example>> true\n'+body);
  assert.ok(result.ok,JSON.stringify(result.diagnostics));
  assert.equal(result.input.layoutOptions.uniformClassifierWidth,false);
  assert.ok(result.diagnostics.every(d=>d.code==='text-style-noop'));
  assert.equal(result.diagnostics.length,2);
});
