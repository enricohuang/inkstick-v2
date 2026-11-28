import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { Resvg } from '@resvg/resvg-js';
import { FrameStyleSchema, parseDiagram, render, renderText } from '@inkstick/core';

const model={type:'class',seed:41,title:'Inbound inspection',nodes:[{id:'Manifest',kind:'class'}]};
const gradient={kind:'linear-gradient',from:'aliceblue',to:'lavender',direction:'horizontal'};
const xml=svg=>new DOMParser().parseFromString(svg,'image/svg+xml');
const group=(svg,role)=>Array.from(xml(svg).getElementsByTagName('g')).find(node=>node.getAttribute('data-document-block')===role);
const paths=node=>Array.from(node.getElementsByTagName('path'));
const text=node=>Array.from(node.getElementsByTagName('text'));

test('Frame style is a typed paint carrier separate from annotation text', () => {
  const style={color:'teal',background:gradient,dash:[1,0,7],width:3,roughness:0.5};
  assert.deepEqual(FrameStyleSchema.parse(style),style);
  for(const invalid of [{text:{color:'red'}},{width:-1},{dash:[4]},{background:'unregistered'}])
    assert.equal(FrameStyleSchema.safeParse(invalid).success,false);
  assert.deepEqual(parseDiagram({...model,header:{text:'Audit',frameStyle:style}}).header.frameStyle,style);
});

test('Border color and box spacing leave the authored text on the backend ink', async () => {
  for (const [renderer,ink] of [['inkstick','#263449'],['excalidraw','#1e1e1e']]) {
    const result=await render({...model,titleFrameStyle:{color:'#2d5870',width:3}},{renderer});
    const title=group(result.svg,'title'), box=result.document.blocks[0];
    assert.deepEqual([box.framed,box.padding,box.height],[true,16,73]);
    assert.equal(text(title)[0].getAttribute('fill'),ink);
    assert.equal(text(title)[0].textContent,model.title);
    assert.ok(paths(title).some(node=>node.getAttribute('stroke')==='#2d5870' && node.getAttribute('stroke-width')==='3'));
    assert.ok(result.document.body.y>=box.y+box.height);
  }
});

test('Pen width, dash and gradient alone leave unframed metadata unchanged', async () => {
  const before=await render(model);
  for (const style of [{width:3},{dash:[1,3]},{strokeGradient:gradient},{color:'transparent'},{background:'#ffffff00'}]) {
    const after=await render({...model,titleFrameStyle:style});
    assert.equal(after.svg,before.svg);
    assert.deepEqual(after.document,before.document);
  }
});

test('A zero-width border clears the stroke while fill and layout remain', async () => {
  const style={color:'blue',background:'yellow',width:4,dash:[2,4]};
  const normal=await render({...model,titleFrameStyle:style});
  const zero=await render({...model,titleFrameStyle:{...style,width:0}});
  assert.deepEqual([normal.width,normal.height],[zero.width,zero.height]);
  assert.ok(paths(group(normal.svg,'title')).some(node=>node.getAttribute('stroke-dasharray')==='2 4'));
  const without=paths(group(zero.svg,'title'));
  assert.ok(without.some(node=>node.getAttribute('fill')==='#ffff00'));
  assert.ok(without.every(node=>node.getAttribute('stroke')==='none'));
  const noFill=await render({...model,titleFrameStyle:{...style,fill:'none'}});
  assert.ok(paths(group(noFill.svg,'title')).every(node=>node.getAttribute('fill')==='none'));
});

test('Header, footer, caption and legend can own independent frame styles', async () => {
  const framed=role=>({text:role,frameStyle:{background:'aliceblue'}});
  const input={...model,header:framed('header'), footer:framed('footer'), caption:framed('caption'),
    legend:{text:'legend',frameStyle:{strokeGradient:gradient}}};
  const result=await render(input);
  for(const role of ['header','footer','caption','legend']) {
    assert.equal(result.document.blocks.find(block=>block.role===role).framed,true);
    assert.equal(text(group(result.svg,role))[0].textContent,role);
  }
  assert.match(paths(group(result.svg,'legend'))[0].getAttribute('stroke'),/^url\(/);
  assert.match((await renderText(input)).text,/caption/);
});

test('The two styles retain their attributed palette colors and exact hexadecimal input', async () => {
  for(const [renderer,themeRed] of [['inkstick','#a64b51'],['excalidraw','#e03131']]){
    const style=color=>({...model,titleFrameStyle:{color}});
    const named=await render(style('red'),{renderer});
    const literal=await render(style('#ff0000'),{renderer});
    assert.equal(paths(group(named.svg,'title'))[0].getAttribute('stroke'),themeRed);
    assert.equal(paths(group(literal.svg,'title'))[0].getAttribute('stroke'),'#ff0000');
  }
  const base=new URL('../third_party/open-color/',import.meta.url);
  const provenance=JSON.parse(await readFile(new URL('provenance.json',base),'utf8'));
  const license=await readFile(new URL('LICENSE',base));
  assert.equal(createHash('sha256').update(license).digest('hex'),provenance.licenseSha256);
});

test('Shared gradients resolve once and a frame remains deterministic for its seed', async () => {
  const input={...model,pageStyle:{background:gradient}, titleFrameStyle:{background:gradient,color:'blue'}};
  for(const renderer of ['inkstick','excalidraw']){
    const a=await render(input,{renderer}), b=await render(input,{renderer});
    assert.equal(a.svg,b.svg);
    assert.equal(xml(a.svg).getElementsByTagName('linearGradient').length,1);
    const variant=await render({...input,seed:model.seed+1},{renderer});
    const edge=svg=>paths(group(svg,'title')).find(node=>node.getAttribute('stroke')!=='none').getAttribute('d');
    assert.notEqual(edge(a.svg),edge(variant.svg));
  }
});

test('The runnable frame-paint example produces readable measured SVG and raster exports', async () => {
  const input=JSON.parse(await readFile(new URL('../examples/document-frame-paints.json',import.meta.url),'utf8'));
  for(const renderer of ['inkstick','excalidraw']){
    const result=await render(input,{renderer});
    assert.equal(text(group(result.svg,'title'))[0].textContent,'Inbound inspection');
    assert.equal(text(group(result.svg,'legend'))[0].textContent,'Solid lines show ownership.');
    const image=new Resvg(result.svg,{font:{loadSystemFonts:false}}).render();
    assert.deepEqual([image.width,image.height],[result.width,result.height]);
  }
});
