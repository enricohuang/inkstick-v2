import assert from 'node:assert/strict';
import test from 'node:test';
import { compileText,compileTextAsync,createMemoryIncludeResolver,render } from '@inkstick/core';

const body='class Depot\nclass LoadingBay\nDepot --> LoadingBay : dispatch';
test('the final trace declaration is located in its original module',async()=>{
  const include=createMemoryIncludeResolver({'trace.iuml':"' debugger\n!pragma svek_trace TRUE"});
  const model=await compileTextAsync('!pragma svek_trace off\n!pragma layout vizjs\n!include trace.iuml\n'+body,{include});
  assert.ok(model.ok,JSON.stringify(model.diagnostics));
  assert.equal(model.input.exportOptions.layoutTrace,true);
  assert.equal(model.sourceMap['exportOptions.layoutTrace'].file,'trace.iuml');
  assert.equal(model.sourceMap['exportOptions.layoutTrace'].line,2);
  const image=await render(model.input);
  assert.equal(image.layoutTrace.passes[0].provider,'graphviz');
  assert.ok(image.layoutTrace.passes[0].dot.endsWith('.dot'));
});

test('off and unknown spellings disable tracing; inactive families warn',()=>{
  for(const value of ['false','off','unknown']){
    const result=compileText('!pragma svek_trace\n!pragma svek_trace '+value+'\n'+body);
    assert.ok(result.ok);assert.equal(result.input.exportOptions.layoutTrace,false);
    assert.equal(result.diagnostics.some(d=>d.code==='text-pragma-noop'),value==='unknown');
  }
  for(const code of ['!pragma layout elk\n'+body,'!pragma layout smetana\n'+body,'participant Gate\nparticipant Dock\nGate -> Dock: request']){
    const result=compileText('!pragma svek_trace on\n'+code);
    assert.ok(result.ok);assert.equal(result.input.exportOptions?.layoutTrace,undefined);
    assert.ok(result.diagnostics.some(d=>d.code==='text-pragma-noop'));
  }
});
