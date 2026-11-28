import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, fontFamily, renderLatex, renderMappedPng, rendererNames, renderPages, renderSvg, renderVdx,
  svgToExcalidraw, svgToImageMap, svgToLatex, svgToVdx } from '@inkstick/core';

const fixture = await readFile(new URL('./fixtures/fonts/sample-catalog.otf',import.meta.url));
const mono = await readFile(new URL('../assets/fonts/InkstickMono-Regular.ttf',import.meta.url));
const cffCatalog = {Catalog:fontFamily([fixture],{license:'Catalog supplied notice & attribution.'})};
const ttfCatalog = {Catalog:fontFamily([mono])};
const graph = (text='Ri',fonts=cffCatalog,settings={}) => diagram('class',{fonts,textFormat:'creole',...settings})
  .class('Book','<font:Catalog>'+text+'</font>').build();
const vectorBase = await renderSvg(graph());
const [rule,family] = vectorBase.match(/@font-face\{font-family:'(InkstickFont[0-9a-f]{24})';src:url\(data:font\/otf;base64,[^)]+\)[^}]+\}/);
const svg = (description, declarations=rule) =>
  '<svg xmlns="http://www.w3.org/2000/svg" width="120" height="80" viewBox="0 0 120 80">'+
  (declarations ? '<style>'+declarations+'</style>' : '')+description+'</svg>';
const text = '<text x="10" y="65" font-size="56" font-family="'+family+'" fill="#000">Ri</text>';
const linked = svg('<a href="#review"><title>Catalog entry</title>'+text+'</a>');
const parsed = (xml) => new DOMParser().parseFromString(xml,'application/xml').documentElement;

function texNotices(tex){
  const prefix = /% Inkstick-Notices-UTF8-Hex: \d+ bytes\n((?:% [0-9a-f]+\n)+)/.exec(tex);
  assert.ok(prefix);
  return Buffer.from(prefix[1].replace(/[^0-9a-f]/g,''),'hex').toString();
}

test('outlines the two actual CFF glyphs in TikZ without a bitmap asset', () => {
  const result = svgToLatex(svg(text));
  assert.equal(result.glyphCount,2);
  assert.equal(result.assets.length,0);
  assert.match(result.tex,/\\pgfpathlineto/);
});

test('retains registered TTF glyphs in the SDK TikZ exporter in both drawing styles', async () => {
  for (const renderer of rendererNames) assert.ok((await renderLatex(graph('Review',ttfCatalog),{renderer})).glyphCount>=6);
});

test('retains registered CFF outlines as VDX geometry', () => {
  const result = svgToVdx(svg(text));
  assert.equal(result.glyphCount,2);
  assert.equal(result.fallbacks.length,0);
  assert.ok(parsed(result.xml).getElementsByTagName('Geom').length>=2);
});

test('retains registered TTF glyphs in the SDK VDX exporter in both drawing styles', async () => {
  for (const renderer of rendererNames) assert.ok((await renderVdx(graph('Review',ttfCatalog),{renderer})).glyphCount>=6);
});

test('copies supplied and embedded notices into a TikZ comment record', () => {
  const notice = texNotices(svgToLatex(vectorBase).tex);
  assert.match(notice,/Catalog supplied notice & attribution\./);
  assert.match(notice,/Copyright 2026 Inkstick contributors/);
});

test('copies supplied and embedded notices into the VDX document description', () => {
  const description = parsed(svgToVdx(vectorBase).xml).getElementsByTagName('Desc')[0].textContent;
  assert.match(description,/Catalog supplied notice & attribution\./);
  assert.match(description,/Copyright 2026 Inkstick contributors/);
});

test('derives selectable image-map bounds from the actual CFF metrics and baseline', () => {
  const [area] = svgToImageMap(linked).areas;
  assert.deepEqual(area.coords,[10,19,66,78]);
  assert.equal(area.alt,'Ri');
  assert.equal(area.href,'#review');
  assert.equal(area.title,'Catalog entry');
});

test('scales measured hit bounds into the requested image-map pixel space', () => {
  const [area] = svgToImageMap(linked,{scale:2}).areas;
  assert.deepEqual(area.coords,[20,38,132,155]);
});

test('transforms the linked glyph aperture using the owning SVG group', () => {
  const image = svg('<g transform="translate(4 3)"><a href="#review">'+text+'</a></g>');
  assert.deepEqual(svgToImageMap(image).areas[0].coords,[14,22,70,80]);
});

test('matches linked registered text bounds and PNG extent across both backends', async () => {
  const model = graph('[[#review Ri]]');
  for(const renderer of rendererNames){
    const mapped = await renderMappedPng(model,{renderer,scale:1.2});
    assert.equal(mapped.png.readUInt32BE(16),mapped.width);
    assert.equal(mapped.png.readUInt32BE(20),mapped.height);
    assert.ok(mapped.areas.some(area=>area.href==='#review'&&area.alt==='Ri'));
  }
});

test('adds a passive link record on the measured VDX glyph outline', () => {
  const result = svgToVdx(linked);
  assert.equal(result.linkCount,1);
  assert.ok(parsed(result.xml).getElementsByTagName('Hyperlink').length>0);
});

test('retains a registered appearance in TikZ when opacity needs a raster asset', () => {
  const result = svgToLatex(svg('<g opacity=".4">'+text+'</g>'));
  assert.equal(result.assets.length,1);
  assert.ok(result.assets[0].data.length>100);
  assert.match(result.fallbacks[0].reason,/opacity/);
});

test('retains a registered appearance in VDX when opacity needs a raster asset', () => {
  const result = svgToVdx(svg('<g opacity=".4">'+text+'</g>'));
  assert.equal(result.fallbacks.length,1);
  assert.ok(parsed(result.xml).getElementsByTagName('ForeignData').length>0);
});

test('keeps custom text appearances as local Excalidraw image files', () => {
  const { scene, sidecar } = svgToExcalidraw(linked);
  assert.ok(scene.elements.some(element=>element.type==='image'&&element.link==='#review'&&element.width>30));
  const [file] = Object.values(scene.files);
  assert.equal(file.mimeType,'image/png');
  assert.match(file.dataURL,/^data:image\/png;base64,iVBOR/);
  assert.match(sidecar.fallbacks[0].reason,/typography/);
});

test('keeps other shapes editable alongside captured typography in an Excalidraw scene', async () => {
  const {scene} = svgToExcalidraw(await renderSvg(graph(),{renderer:'excalidraw'}));
  assert.ok(scene.elements.some(element=>element.type==='rectangle'));
  assert.ok(scene.elements.some(element=>element.type==='image'));
});

test('retains original registered font bytes and text in the Excalidraw source sidecar', async () => {
  const model = graph();
  const {sidecar} = svgToExcalidraw(await renderSvg(model,{metadata:true}));
  assert.deepEqual(sidecar.metadata.model.fonts,model.fonts);
  assert.equal(sidecar.metadata.model.nodes[0].label,model.nodes[0].label);
  assert.ok(sidecar.notices.some(notice=>notice.text.includes('Catalog supplied notice & attribution.')));
});

test('carries the embedded legal records into editable scenes that omit source metadata', () => {
  const {sidecar} = svgToExcalidraw(svg(text));
  assert.equal(sidecar.metadata,undefined);
  assert.ok(sidecar.notices.some(notice=>notice.text.includes('Copyright 2026 Inkstick contributors')));
});

test('works on independent physical tiles of a captured font document', async () => {
  const model = graph('Ri',cffCatalog,{exportOptions:{pages:{columns:2,rows:1},svg:{dimensionStyle:false}}});
  const tiles = await renderPages(model);
  assert.equal(tiles.length,2);
  for (const tile of tiles){
    assert.ok(svgToVdx(tile.svg).width>0);
    assert.ok(svgToLatex(tile.svg).height>0);
  }
});

test('reports missing measured bytes consistently for vector, image-map and editable-scene exports', () => {
  const missing = svg('<a href="#review">'+text+'</a>','');
  for(const encode of [svgToVdx,svgToLatex,svgToImageMap,svgToExcalidraw])
    assert.throws(()=>encode(missing),/needs embedded bytes/);
});

test('keeps linked registered typography and its raster bytes deterministic', () => {
  for(const encode of [svgToVdx,svgToLatex,svgToImageMap,svgToExcalidraw])
    assert.deepEqual(encode(linked),encode(linked));
});
