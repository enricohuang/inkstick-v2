import assert from 'node:assert/strict';
import test from 'node:test';
import { createMemoryIncludeResolver,parseText,parseTextAsync,render,renderDocuments,renderText,SmetanaError,GraphvizProcessError } from '@inkstick/core';
const body='class Receiving\nclass Shipping\nReceiving --> Shipping';

test('a runtime error retains the original pragma line through automatic includes',async()=>{
  const source='@startuml\n!include provider.ink\n'+body+'\n@enduml';
  const provider="' Use the optional local runtime\n  !pragma layout smetana";
  const model=await parseTextAsync(source,{include:createMemoryIncludeResolver({'provider.ink':provider})});
  for(const output of [render,renderText]) await assert.rejects(output(model),error=>{
    assert.ok(error instanceof SmetanaError);
    const [diagnostic]=error.diagnostics;
    assert.equal(diagnostic.location.file,'provider.ink');
    assert.equal(diagnostic.location.line,2);
    assert.equal(diagnostic.location.column,3);
    assert.equal(diagnostic.sourceLine,'  !pragma layout smetana');
    return true;
  });
  assert.ok(!JSON.stringify(model).includes('provider.ink'));
});

test('a wrapped source and selected document preserve the Graphviz origin',async()=>{
  const source="' Root note\n@startuml\n!pragma layout vizjs\n"+body+'\n@enduml';
  const graphviz={executable:'/unavailable-graphviz-layout/dot'};
  await assert.rejects(render(parseText(source),{graphviz}),error=>{
    assert.ok(error instanceof GraphvizProcessError);assert.equal(error.diagnostics[0].location.line,3);
    return true;
  });
  await assert.rejects(renderDocuments(source,{graphviz}),error=>{
    assert.equal(error.diagnostics[0].sourceLine,'!pragma layout vizjs');
    return true;
  });
});
