import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, fontFace, fontFamily, rendererNames, renderEps, renderPages, renderPdf, renderSvg,
  svgToEps, svgToPdf, svgsToPdf } from '@inkstick/core';
import { fontExportName } from '../dist/font-export.js';

const [kalam,cff] = await Promise.all([
  '../assets/fonts/Kalam-Regular.ttf','./fixtures/fonts/sample-catalog.otf',
].map(path=>readFile(new URL(path,import.meta.url))));
const ttfFace = fontFace(kalam);
const cffFace = fontFace(cff);
const catalog = (license = 'Catalog typography notice.') => ({Catalog:fontFamily([ttfFace,cffFace],{license})});
const classSheet = (title = 'Ri', settings = {}) => diagram('class',{
  title,titleStyle:{text:{font:'Catalog',italic:true,weight:650,size:28}},fonts:catalog(),...settings,
}).class('Book').build();

function outlineSvg(source, art = '<text x="10" y="60" font-size="28">Ri</text>') {
  const match = /(@font-face\{font-family:'(InkstickFont[0-9a-f]{24})';src:url\(data:font\/otf;base64,([^)]+)\)[^}]+\})/.exec(source);
  assert.ok(match);
  return '<svg xmlns="http://www.w3.org/2000/svg" width="100" height="75" viewBox="0 0 100 75">'+
    '<style>'+match[1]+'</style><g font-family="'+match[2]+'">'+art+'</g></svg>';
}
function epsNotices(eps) {
  const match = /% Inkstick-Notices-UTF8-Hex: \d+ bytes\n((?:% [0-9a-f]+\n)+)/.exec(eps);
  return Buffer.from(match[1].replace(/[^0-9a-f]/g,''),'hex').toString();
}
const pdfCode = bytes => bytes.toString('latin1');
const captured = new RegExp(fontExportName(cffFace));

test('writes PDF TrueType subsets for explicitly selected captured regular faces', async () => {
  const model = classSheet('Review',{titleStyle:{text:{font:'Catalog',weight:400}}});
  const pdf = pdfCode(await renderPdf(model));
  assert.match(pdf,/\/FontFile2/);
  assert.match(pdf,new RegExp(fontExportName(ttfFace)));
  assert.match(pdf,/\/ToUnicode/);
});

test('writes PDF CFF subsets for selected italic outlines', async () => {
  const pdf = pdfCode(await svgToPdf(await renderSvg(classSheet())));
  assert.match(pdf,/\/FontFile3/);
  assert.match(pdf,captured);
  assert.match(pdf,/\/ToUnicode/);
});

test('retains deterministic PDF bytes with snapshots', async () => {
  const svg = await renderSvg(classSheet());
  assert.deepEqual(await svgToPdf(svg),await svgToPdf(svg));
});

test('keeps source and font notice attachments separate in PDF', async () => {
  const pdf = pdfCode(await svgToPdf(await renderSvg(classSheet(),{metadata:true})));
  assert.match(pdf,/inkstick-font-licenses\.txt/);
  assert.match(pdf,/inkstick-registered-font-notices\.txt/);
  assert.match(pdf,/inkstick-source-1\.json/);
  assert.equal((pdf.match(/\/EmbeddedFiles/g) ?? []).length,1);
});

test('subsets identical captured faces once in a PDF booklet', async () => {
  const views = await Promise.all(['Ri','iR'].map(caption=>renderSvg(classSheet(caption))));
  const pdf = pdfCode(await svgsToPdf(views));
  assert.match(pdf,/\/Count 2\b/);
  assert.equal((pdf.match(/\/FontFile3/g) ?? []).length,1);
});

test('shares the registered face across physical page shells', async () => {
  const model = classSheet('Ri',{exportOptions:{pages:{columns:2,rows:1},svg:{dimensionStyle:false}}});
  const views = await renderPages(model);
  const pdf = pdfCode(await svgsToPdf(views.map(view=>view.svg)));
  assert.match(pdf,/\/Count 2\b/);
  assert.match(pdf,captured);
});

test('accepts multiple actual registered faces under different deterministic aliases', async () => {
  const [one,two] = await Promise.all([
    renderSvg(classSheet()),renderSvg(classSheet('Review',{titleStyle:{text:{font:'Catalog',weight:400}}})),
  ]);
  const pdf = pdfCode(await svgsToPdf([one,two]));
  assert.match(pdf,captured);
  assert.match(pdf,new RegExp(fontExportName(ttfFace)));
});

test('refuses conflicting bytes for the same embedded PDF family across pages', async () => {
  const first = outlineSvg(await renderSvg(classSheet()));
  const encoded = /data:font\/otf;base64,([^)]+)/.exec(first)[1];
  const bytes = Buffer.from(encoded,'base64');
  const tables = bytes.readUInt16BE(4);
  let table;
  for (let index = 0; index < tables; index++) {
    const record = 12 + 16*index;
    if (bytes.toString('ascii',record,record+4)==='post') table = bytes.readUInt32BE(record+8);
  }
  assert.notEqual(table,undefined);
  bytes.writeInt32BE(1,table+4);
  const second = first.replace(encoded,bytes.toString('base64'));
  await assert.rejects(svgsToPdf([first,second]),/Conflicting snapshots/);
});

test('accepts captured measured text in an inline viewport without filesystem font lookup', async () => {
  const svg = outlineSvg(await renderSvg(classSheet()));
  assert.match(pdfCode(await svgToPdf(svg)),captured);
});

test('uses native EPS contours for captured CFF glyphs', async () => {
  const svg = outlineSvg(await renderSvg(classSheet()));
  const eps = svgToEps(svg);
  assert.match(eps,/EPSF-3\.0/);
  assert.match(eps,/lineto/);
  assert.doesNotMatch(eps,/\/FontType 3 def/);
  assert.match(epsNotices(eps),/Copyright 2026 Inkstick contributors/);
});

test('uses selectable EPS Type 3 glyph programs for both static outline formats', async () => {
  for(const input of [classSheet(),classSheet('Review',{titleStyle:{text:{font:'Catalog'}}})]){
    const eps = svgToEps(await renderSvg(input),{text:'selectable'});
    assert.match(eps,/\/FontType 3 def/);
    assert.match(eps,/\bshow\b/);
  }
});

test('retains captured and supplied notices in EPS comment records', async () => {
  const eps = svgToEps(await renderSvg(classSheet()));
  const notice = epsNotices(eps);
  assert.match(notice,/Catalog typography notice\./);
  assert.match(notice,/Distributed under the Inkstick project MIT License\./);
});

test('retains registered fonts and notices in selectable embedded EPS artwork', async () => {
  const inner = outlineSvg(await renderSvg(classSheet()));
  const outer = '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="150" viewBox="0 0 200 150">'+
    '<image x="10" y="10" width="150" height="110" href="data:image/svg+xml;base64,'+Buffer.from(inner).toString('base64')+'"/></svg>';
  const eps = svgToEps(outer,{text:'selectable'});
  assert.match(eps,/% Inkstick-Compositing-Islands: 0/);
  assert.match(eps,/\/FontType 3 def/);
  assert.match(epsNotices(eps),/Copyright 2026 Inkstick contributors/);
});

test('composites translucent captured EPS text with the same font files as vector ink', async () => {
  const inner = outlineSvg(await renderSvg(classSheet()),'<g opacity=".5"><text x="10" y="60" font-size="28">Ri</text></g>');
  const eps = svgToEps(inner);
  assert.match(eps,/% Inkstick-Compositing-Islands: 1/);
  assert.match(eps,/\/ImageType 1/);
});

test('refuses a missing declared face in both print adapters', async () => {
  const svg = outlineSvg(await renderSvg(classSheet())).replace(/<style>[^<]+<\/style>/,'');
  assert.throws(()=>svgToEps(svg),/needs embedded bytes/);
  await assert.rejects(svgToPdf(svg),/needs embedded bytes/);
});

test('preserves local notice data for PDF and EPS with a legacy SVG notice marker', async () => {
  const svg = (await renderSvg(classSheet())).replace('data-inkstick-font-license=','data-inkstick-font-licenses=');
  assert.match(epsNotices(svgToEps(svg)),/Catalog typography notice/);
  assert.match(pdfCode(await svgToPdf(svg)),/inkstick-registered-font-notices\.txt/);
});

test('shares Class geometry at print size with both style backends', async () => {
  const model = classSheet();
  for(const renderer of rendererNames){
    const [rendered] = await renderEps(model,{renderer,text:'selectable'});
    assert.match(rendered.eps,/\/FontType 3 def/);
    assert.ok(rendered.width>0 && rendered.height>0);
  }
});

test('retains the private font name check when reading a captured snapshot for print', async () => {
  const svg = (await renderSvg(classSheet())).replaceAll(fontExportName(cffFace),'InkstickFont'+'2'.repeat(24));
  assert.throws(()=>svgToEps(svg),/match their declared export family/);
  await assert.rejects(svgToPdf(svg),/match their declared export family/);
});
