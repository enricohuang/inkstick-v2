import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { Resvg } from '@resvg/resvg-js';
import { FrameStyleSchema, render, renderEps } from '@inkstick/core';

const model={type:'class',seed:57,title:'Inspection order',nodes:[{id:'Receipt',kind:'class'}]};
const fills=['hachure','cross-hatch','dots','zigzag','dashed','zigzag-line'];
const withFill=(fill, style={})=>({...model,titleFrameStyle:{color:'red',fill,...style}});
const xml=svg=>new DOMParser().parseFromString(svg,'image/svg+xml');
const patterns=svg=>Array.from(xml(svg).getElementsByTagName('pattern'));

test('All named frame patterns use bounded role-anchored SVG tiles', async () => {
  for(const fill of fills) {
    assert.equal(FrameStyleSchema.parse({fill}).fill,fill);
    const drawing=await render(withFill(fill));
    const frame=drawing.document.blocks[0];
    const [tile]=patterns(drawing.svg);
    assert.equal(patterns(drawing.svg).length,1);
    assert.deepEqual(['x','y','width','height'].map(k=>Number(tile.getAttribute(k))),[frame.x,frame.y,24,24]);
    assert.equal(tile.getAttribute('data-frame-pattern'),fill);
    assert.equal(tile.getAttribute('patternUnits'),'userSpaceOnUse');
    assert.ok(tile.toString().length < 2600);
  }
});

test('All six fills preserve the same seed and vary with a new seed in both rendering styles', async () => {
  for(const renderer of ['inkstick','excalidraw'])for(const fill of fills) {
    const input=withFill(fill,{roughness:0});
    const [initial,duplicate,changed]=await Promise.all([
      render(input,{renderer}),render(input,{renderer}),render({...input,seed:model.seed+1},{renderer}),
    ]);
    assert.equal(initial.svg,duplicate.svg,fill);
    assert.notEqual(patterns(initial.svg)[0].firstChild.toString(), patterns(changed.svg)[0].firstChild.toString(),fill);
    assert.deepEqual(initial.document,changed.document);
  }
});

test('Hatch, cross-hatch, dashes and the two zigzags remain visibly distinct', async () => {
  const geometries = await Promise.all(fills.filter(name=>name!=='dots').map(async fill=>{
    const tile=patterns((await render(withFill(fill))).svg)[0];
    return tile.firstChild.toString();
  }));
  assert.equal(new Set(geometries).size,5);
  const dots=patterns((await render(withFill('dots'))).svg)[0];
  assert.equal(dots.getElementsByTagName('circle').length,9);
});

test('Gradient and hatch ink are independent and zero width clears only the perimeter', async () => {
  const background={kind:'linear-gradient',from:'ivory',to:'aliceblue',direction:'diagonal-down'};
  const drawing=await render(withFill('hachure',{width:0,background}));
  const tree=xml(drawing.svg);
  const tile=tree.getElementsByTagName('pattern')[0];
  assert.equal(tree.getElementsByTagName('linearGradient').length,1);
  assert.equal(tile.firstChild.getAttribute('stroke'),'#e8b6bc');
  const title=Array.from(tree.getElementsByTagName('g')).find(row=>row.getAttribute('data-document-block')==='title');
  assert.equal(Array.from(title.getElementsByTagName('path')).every(path=>path.getAttribute('stroke')==='none'),true);
  assert.match(title.textContent,/Inspection order/);
});

test('Logical page insets translate the pattern origin with the measured box', async () => {
  const model=withFill('dots');
  const [before,after]=await Promise.all([
    render(model), render({...model,pageStyle:{margin:{top:7,right:11,left:9,bottom:13}}}),
  ]);
  const [a,b]=[patterns(before.svg)[0],patterns(after.svg)[0]];
  assert.deepEqual(['x','y'].map(k=>Number(b.getAttribute(k))-Number(a.getAttribute(k))),[9,7]);
  assert.equal(a.firstChild.toString(),b.firstChild.toString());
});

test('Both working styles retain visible dot ink inside the frame and no ink in the sheet margin', async () => {
  const input=withFill('dots',{background:'ivory',width:0});
  for(const [renderer,ink] of [['inkstick','#e8b6bc'],['excalidraw','#ffc9c9']]){
    const r=await render(input,{renderer});
    const box=r.document.blocks[0];
    const image=new Resvg(r.svg,{font:{loadSystemFonts:false}}).render();
    const rgba=image.pixels;
    const wanted=Buffer.from(ink.slice(1),'hex');
    let pixels=0,outside=0;
    for(let y=0;y<image.height;y++)for(let x=0;x<image.width;x++){
      const at=(y*image.width+x)*4;
      if(wanted.every((value,channel)=>Math.abs(value-rgba[at+channel])<=7)){
        pixels++;
        if(x<box.x-1||x>box.x+box.width+1||y<box.y-1||y>box.y+box.height+1) outside++;
      }
    }
    assert.ok(pixels>10,renderer);
    assert.equal(outside,0,renderer);
  }
});

test('The runnable example retains three physical pattern resources in the EPS carrier', async () => {
  const input=JSON.parse(await readFile(new URL('../examples/document-frame-patterns.json',import.meta.url),'utf8'));
  const svg=(await render(input)).svg;
  assert.deepEqual(patterns(svg).map(node=>node.getAttribute('data-frame-pattern')),['cross-hatch','dots','dashed']);
  const [{eps}]=await renderEps(input);
  assert.equal((eps.match(/makepattern setpattern/g)??[]).length >= 3,true);
});

test('Excalidraw preserves the authored dash array and the hatch-to-outline width ratio', async () => {
  const styled=withFill('zigzag',{width:3,dash:[1,0,7]});
  const result=await render(styled,{renderer:'excalidraw'});
  const hatch=patterns(result.svg)[0].firstChild;
  assert.equal(hatch.getAttribute('stroke-width'),'1.5');
  assert.equal(hatch.getAttribute('stroke-dasharray'),'1 0 7');
  assert.match(result.svg,/stroke-width="3" fill="none" stroke-dasharray="1 0 7"/);
});
