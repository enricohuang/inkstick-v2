import assert from 'node:assert/strict';
import test from 'node:test';
import { compileText,compileTextAsync,createMemoryIncludeResolver,render } from '@inkstick/core';
const graph='class Depot <<Measured>>\nclass Holding\nDepot --> Holding : inspect';

test('qualified minimums lower to measured boxes with physical include locations',async()=>{
  const include=createMemoryIncludeResolver({'sizing.iuml':'skinparam minClassWidth<<Measured>> 285'});
  const compilation=await compileTextAsync('!include sizing.iuml\n'+graph,{include});
  assert.ok(compilation.ok,JSON.stringify(compilation.diagnostics));
  const rule=compilation.input.styleRules.findIndex(rule=>rule.selector.notation==='classifier-box');
  assert.equal(compilation.sourceMap[`styleRules.${rule}.style.minimumWidth`].file,'sizing.iuml');
  const result=await render(compilation.input);
  assert.equal(result.layout.nodes[0].width,285);
  assert.ok(result.layout.nodes[1].width<285);
});

test('normalization and zero fallback preserve sequential source values',async()=>{
  const arithmetic=compileText('skinparam minClassWidth "-2,85"\n'+graph);
  assert.ok(arithmetic.ok);assert.equal(arithmetic.diagnostics[0].code,'text-style-noop');
  assert.equal((await render(arithmetic.input)).layout.nodes[0].width,285);
  const reset=compileText('skinparam minClassWidth 285\nskinparam minClassWidth none\n'+graph);
  assert.ok(reset.ok);assert.ok((await render(reset.input)).layout.nodes[0].width<285);
});
