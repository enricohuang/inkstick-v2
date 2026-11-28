import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, extractDiagramMetadata, fontFace, fontFamily, render, rendererNames, renderPages, renderSvg, svgToPng } from '@inkstick/core';
import { fontExportName } from '../dist/font-export.js';
import { decodeFontSnapshot } from '../dist/fonts.js';
import { getDiagramRenderingBackend } from '../dist/render/backend.js';
import { registeredSvgFonts } from '../dist/render/font-resources.js';
import { registeredClassExample, registeredSequenceExample } from '../examples/registered-font-diagrams.mjs';

const [ttf,otf,mono] = await Promise.all([
  '../assets/fonts/Kalam-Regular.ttf','./fixtures/fonts/sample-catalog.otf','../assets/fonts/InkstickMono-Regular.ttf',
].map(path=>readFile(new URL(path,import.meta.url))));
const regular = fontFace(ttf);
const italic = fontFace(otf);
const catalog = (faces = [regular,italic]) => ({'Catalog Trial':fontFamily(faces)});
const fonts = catalog();
const styled = (text,style={},supplied=fonts) => diagram('class',{
  title:text,titleStyle:{text:{font:'Catalog Trial',...style}},fonts:supplied,
}).class('Book').build();
const root = svg => new DOMParser().parseFromString(svg,'image/svg+xml').documentElement;
const textElements = svg => Array.from(root(svg).getElementsByTagName('text'));
const registered = svg => textElements(svg).filter(row=>row.getAttribute('font-family')?.startsWith('InkstickFont'));
const chosen = svg => registered(svg)[0].getAttribute('font-family');
const expected = face => fontExportName(face);
const fontMap = svg => registeredSvgFonts(root(svg));

test('carries captured original resources in canonical models and recovered source metadata', async () => {
  const model = styled('Private collection');
  const svg = await renderSvg(model,{metadata:true});
  assert.deepEqual(extractDiagramMetadata(svg).model.fonts,model.fonts);
});

test('chooses a documented family using a case-insensitive authored name', async () => {
  assert.equal(chosen(await renderSvg(styled('Review',{font:'catalog trial'}))),expected(regular));
});

test('embeds only used faces and their attached licenses', async () => {
  const model = styled('Review',{},{
    'Catalog Trial':fontFamily([regular],{license:'Supplied used notice',source:'Font distribution example'}),
    Unused:fontFamily([italic],{license:'Supplied unused notice'}),
  });
  const svg = await renderSvg(model);
  assert.deepEqual([...fontMap(svg).keys()],[expected(regular)]);
  assert.match(svg,/<style data-inkstick-font-assets="true">@font-face\{/);
  assert.match(svg,/Catalog Trial\nFont distribution example\nSupplied used notice/);
  assert.match(svg,/Supplied used notice/);
  assert.doesNotMatch(svg,/Supplied unused notice/);
});

test('gives different captured bytes separate family names even with the same authored name', async () => {
  const previous = await renderSvg(styled('Ri',{},catalog([fontFace(mono)])));
  const current = await renderSvg(styled('Ri',{},catalog([italic])));
  assert.notEqual(chosen(previous),chosen(current));
});

test('gives two descriptors distinct isolated identities even when their bytes are the same', async () => {
  const lighter = fontFace(ttf,{weight:300}), heavier = fontFace(ttf,{weight:700});
  const family = catalog([lighter,heavier]);
  assert.equal(chosen(await renderSvg(styled('Review',{weight:300},family))),expected(lighter));
  assert.equal(chosen(await renderSvg(styled('Review',{weight:700},family))),expected(heavier));
  assert.notEqual(expected(lighter),expected(heavier));
});

test('tries weights through 500 before searching lighter faces for a request from 400 to 500', async () => {
  const faces = [300,440,500,600].map(weight=>fontFace(ttf,{weight}));
  assert.equal(chosen(await renderSvg(styled('Review',{weight:450},catalog(faces)))),expected(faces[2]));
});

test('searches lighter faces first below 400', async () => {
  const faces = [250,400].map(weight=>fontFace(ttf,{weight}));
  assert.equal(chosen(await renderSvg(styled('Review',{weight:390},catalog(faces)))),expected(faces[0]));
});

test('searches heavier faces first above 500', async () => {
  const faces = [500,850].map(weight=>fontFace(ttf,{weight}));
  assert.equal(chosen(await renderSvg(styled('Review',{weight:550},catalog(faces)))),expected(faces[1]));
});

test('searches the requested italic style before its weight', async () => {
  assert.equal(chosen(await renderSvg(styled('Ri',{weight:400,italic:true}))),expected(italic));
});

test('uses captured italic outlines with no second skew and no matching-weight stroke', async () => {
  const svg = await renderSvg(styled('Ri',{weight:650,italic:true}));
  const [run] = registered(svg);
  assert.equal(run.hasAttribute('stroke'),false);
  assert.doesNotMatch(run.getAttribute('transform'),/skew/);
  assert.equal(fontMap(svg).get(expected(italic)).kind,'otf');
});

test('adds only missing synthetic weight and slant when the registered face is upright', async () => {
  const svg = await renderSvg(styled('Review',{weight:700,italic:true},catalog([regular])));
  const [run] = registered(svg);
  assert.equal(run.getAttribute('font-family'),expected(regular));
  assert.match(run.getAttribute('transform'),/skewX/);
  assert.equal(Number(run.getAttribute('stroke-width')),28*.045);
});

test('uses the captured face advances and glyph paths in both drawing styles', async () => {
  const model = styled('Ri',{weight:650,italic:true,size:25});
  const original = decodeFontSnapshot(italic.data).font;
  const originalRun = original.layout('Ri');
  for (const renderer of rendererNames) {
    const drawing = await render(model,{renderer});
    const metric = getDiagramRenderingBackend(model,{renderer}).text.resolveFont({font:'Catalog Trial',italic:true});
    assert.equal(metric.measure('Ri',25),25);
    const captured = fontMap(drawing.svg).get(expected(italic)).font;
    assert.deepEqual(captured.layout('Ri').glyphs.map(glyph=>glyph.path.toSVG()),originalRun.glyphs.map(glyph=>glyph.path.toSVG()));
  }
});

test('uses named inline spans in Class compartments without affecting neighboring text', async () => {
  const model = diagram('class',{fonts,textFormat:'creole'})
    .class('Book','Record',{attributes:['slot <font:Catalog Trial>17</font> available']}).build();
  const svg = await renderSvg(model);
  const [run] = registered(svg);
  assert.equal(run.textContent,'17');
  assert.ok(textElements(svg).some(row=>row.textContent.includes('available')&&row.getAttribute('font-family')==='Kalam'));
});

test('uses registered spans in Sequence participants and message rows', async () => {
  const model = diagram('sequence',{fonts,textFormat:'creole'})
    .participant('Desk','<font:Catalog Trial>Desk</font>').participant('Shelf')
    .message('Desk','Shelf','File <font:Catalog Trial>review</font>').build();
  const runs = registered(await renderSvg(model));
  assert.ok(runs.some(row=>row.textContent==='Desk'));
  assert.ok(runs.some(row=>row.textContent==='review'));
});

test('uses the registered face in a Timing track caption', async () => {
  const model = diagram('timing',{fonts,textFormat:'creole',duration:4})
    .track('Shelf','<font:Catalog Trial>Review</font>',['open','close'],'open').change('Shelf',2,'close').build();
  assert.ok(registered(await renderSvg(model)).some(run=>run.textContent==='Review'));
});

test('preserves the same face on wrapped document prose and inside table data', async () => {
  const model = diagram('class',{fonts,textFormat:'creole',
    caption:{text:'Review library items and note their status',style:{text:{font:'Catalog Trial',wrapWidth:64}}},
    title:'|= Slot |= Count |\n| <font:Catalog Trial>Review</font> | 4 |',
  }).class('Book').build();
  const svg = await renderSvg(model);
  const runs = registered(svg);
  assert.ok(runs.some(run=>run.textContent==='Review'&&run.parentNode.getAttribute('data-rich-block')==='table'));
  assert.ok(runs.length>=4);
});

test('measures an SVG width sample using the selected registered font', async () => {
  const model = {...styled('Ri',{size:25,italic:true,weight:650}),
    exportOptions:{svg:{textWidths:{Ri:'i'}}}};
  const [run] = registered(await renderSvg(model));
  const match = /scale\(([^ ]+) 1\)/.exec(run.getAttribute('transform'));
  assert.equal(Number(match[1]),.29);
});

test('rasterizes the deterministic outline of the supplied face in SVG-host-independent PNG', async () => {
  const model = styled('Ri Ri Ri',{size:24,italic:true,weight:650});
  const source = await renderSvg(model);
  const bitmap = svgToPng(source);
  assert.deepEqual(svgToPng(source),bitmap);
  const fallback = await renderSvg(styled('Ri Ri Ri',{size:24,italic:true,weight:650,font:'diagram'}));
  assert.notDeepEqual(svgToPng(fallback),bitmap);
});

test('rejects a resource whose private family disagrees with the embedded name', async () => {
  const svg = await renderSvg(styled('Ri'));
  const falseName = 'InkstickFont'+'0'.repeat(24);
  assert.throws(()=>svgToPng(svg.replaceAll(expected(regular),falseName)),/match their declared export family/);
});

test('preserves each supplied notice when aliases share a captured face', async () => {
  const model = diagram('class',{textFormat:'creole',fonts:{
    First:fontFamily([regular],{license:'First original notice'}),
    Second:fontFamily([regular],{license:'Second original notice'}),
  }}).class('Book','<font:First>One</font> <font:Second>Two</font>').build();
  const svg = await renderSvg(model);
  assert.equal(fontMap(svg).size,1);
  for(const notice of ['First original notice','Second original notice']) assert.ok(svg.includes(notice));
});

test('retains the snapshot in independently rasterizable physical tiles', async () => {
  const model = {...styled('Review'),exportOptions:{pages:{columns:2,rows:1}}};
  const tiles = await renderPages(model);
  assert.equal(tiles.length,2);
  for (const tile of tiles) {
    assert.ok(fontMap(tile.svg).has(expected(regular)));
    assert.ok(svgToPng(tile.svg).length>0);
  }
});

test('builds both runnable examples as SVG and PNG in each drawing style', async () => {
  for (const make of [registeredClassExample,registeredSequenceExample]) {
    const diagram = await make();
    for (const renderer of rendererNames) {
      const svg = await renderSvg(diagram,{renderer});
      assert.ok(registered(svg).length>0);
      assert.ok(svgToPng(svg).length>0);
    }
  }
});
