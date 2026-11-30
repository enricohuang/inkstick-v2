import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import test from 'node:test';
import { diagram,render } from '@inkstick/core';

const model=engine=>diagram('class',{direction:'left'}).layoutEngine(engine).traceLayout()
  .class('Receiving').class('Shipping').associate('Receiving','Shipping',{label:'signed manifest'}).build();
const receipt=(trace,name)=>trace.artifacts.find(row=>row.fileName===name)?.text;
const host='/usr/bin/dot';

test('bundled Graphviz snapshots the exact numeric request and keeps trace out of SVG bytes',async()=>{
  const traced=await render(model('graphviz'));
  const [pass]=traced.layoutTrace.passes;
  const dot=receipt(traced.layoutTrace,pass.dot);
  assert.equal(pass.provider,'graphviz');assert.match(dot,/digraph/);
  assert.ok(!dot.includes('Receiving')&&!dot.includes('signed manifest'));
  assert.match(receipt(traced.layoutTrace,pass.svg),/<svg/);
  const ordinary=await render({...model('graphviz'),exportOptions:{layoutTrace:false}});
  assert.equal(ordinary.svg,traced.svg);
});

test('native Graphviz and Smetana record independent raw layout formats',{skip:!existsSync(host)||!process.env.INKSTICK_TEST_SMETANA_JAR},async()=>{
  const graphviz=await render(model('graphviz'),{graphviz:{executable:host}});
  const [native]=graphviz.layoutTrace.passes;
  assert.match(receipt(graphviz.layoutTrace,native.plain),/^graph 1 /);
  assert.match(receipt(graphviz.layoutTrace,native.dot),/unit0 -> unit1/);
  assert.match(receipt(graphviz.layoutTrace,native.svg),/<svg/);
  const smetana=await render(model('smetana'),{smetana:{jar:process.env.INKSTICK_TEST_SMETANA_JAR}});
  const [bridge]=smetana.layoutTrace.passes;
  const request=JSON.parse(receipt(smetana.layoutTrace,bridge.input));
  assert.equal(request.coordinateReflection,'x');
  assert.match(request.protocol,/^inkstick-smetana 1\ngraph LR /);
  assert.match(receipt(smetana.layoutTrace,bridge.plain),/^graph 1 /);
  assert.ok(receipt(smetana.layoutTrace,'render.svg').includes('signed manifest'));
});
