import assert from 'node:assert/strict';
import { test } from 'node:test';
import { svgToEps, svgToExcalidraw, svgToImageMap, svgToLatex, svgToPdf, svgToPng, svgToVdx, svgsToPdf } from '../dist/index.js';
import { cjkFont, cjkFontPaths } from '../dist/render/cjk-fonts.js';

const fontName = char => 'Inkstick CJK ' + (char.codePointAt(0) >>> 8).toString(16).toUpperCase().padStart(4,'0');
const drawing = (body) => '<svg xmlns="http://www.w3.org/2000/svg" width="150" height="80" viewBox="0 0 150 80">' +
  '<title>Storage</title>' + body + '</svg>';
const label = (value, family = fontName(value), attributes = '') =>
  `<text x="16" y="46" fill="#263449" font-size="28" font-family="${family}" ${attributes}>${value}</text>`;
const han = drawing(label('庫'));
const kana = drawing(label('カ'));
const hangul = drawing(label('재'));

test('resolves a pinned family and shares the exact decoded face', () => {
  const one = cjkFont(fontName('庫'));
  assert.equal(cjkFont(fontName('庫')),one);
  assert.equal(one.font.familyName,fontName('庫'));
  assert.ok(one.bytes.length>0);
  assert.ok(one.font.hasGlyphForCodePoint('庫'.codePointAt(0)));
});

test('collects only present packaged font families from a drawing', () => {
  const svg = drawing(label('庫')+label('庫')+label('カ')+label('M','Kalam')+label('M','Inkstick CJK dead'));
  assert.deepEqual(cjkFontPaths(svg),[cjkFont(fontName('庫')).path,cjkFont(fontName('カ')).path]);
  assert.deepEqual(cjkFontPaths(drawing(label('M','Kalam'))),[]);
});

test('rasterizes distinct Han characters to distinct pixels with no system fonts', () => {
  const different = drawing(label('庫') + label('店',fontName('店'),'display="none"'));
  assert.deepEqual(svgToPng(different),svgToPng(han));
  assert.notDeepEqual(svgToPng(han),svgToPng(drawing(label('店'))));
  assert.notDeepEqual(svgToPng(han),svgToPng(drawing('')));
});

test('preserves the viewport with Kana and Hangul text', () => {
  const images = [svgToPng(kana),svgToPng(hangul)];
  for (const bytes of images) assert.deepEqual([bytes.readUInt32BE(16),bytes.readUInt32BE(20)],[150,80]);
  assert.notDeepEqual(images[0],images[1]);
});

test('bounds a link with the actual glyph advance and same font ascender', () => {
  const svg = drawing('<a href="#storage">'+label('庫')+'</a>');
  const [area] = svgToImageMap(svg).areas;
  const {font} = cjkFont(fontName('庫'));
  const scale = 28/font.unitsPerEm;
  const advance = font.layout('庫').positions[0].xAdvance*scale;
  assert.equal(area.href,'#storage');
  assert.deepEqual(area.coords,[16,Math.floor(46-font.ascent*scale),Math.ceil(16+advance),Math.ceil(46-font.descent*scale)]);
});

test('embeds the approved Han face in a PDF document', async () => {
  const pdf = await svgToPdf(han);
  assert.match(pdf.subarray(0,8).toString(),/^%PDF/);
  assert.ok(pdf.includes(Buffer.from('InkstickCJK005E')));
  assert.ok(pdf.includes(Buffer.from('inkstick-font-licenses.txt')));
});

test('embeds distinct verified faces across pages deterministically', async () => {
  const first = await svgsToPdf([han,kana,hangul,han]);
  const second = await svgsToPdf([han,kana,hangul,han]);
  assert.deepEqual(first,second);
  for (const name of ['InkstickCJK005E','InkstickCJK0030','InkstickCJK00C7'])
    assert.ok(first.includes(Buffer.from(name)));
});

test('makes a native PostScript outline for the explicit bundled font', () => {
  const eps = svgToEps(han);
  assert.match(eps,/EPSF-3\.0/);
  const vertices = (value) => Array.from(value.matchAll(/\b(?:curveto|lineto)\b/g)).length;
  assert.ok(vertices(eps)>vertices(svgToEps(drawing(''))) + 10);
});

test('makes a selectable Type 3 EPS font from its glyph contours', () => {
  const eps = svgToEps(kana,{text:'selectable'});
  assert.match(eps,/\/FontType 3 def/);
  assert.match(eps,/InkstickEPS\d+ findfont/);
});

test('draws CJK with TikZ paths from the pinned outlines', () => {
  const result = svgToLatex(kana);
  assert.match(result.tex,/\\begin\{tikzpicture\}/);
  assert.equal(result.glyphCount,1);
  assert.ok(result.pathCount>0);
  assert.deepEqual(result.fallbacks,[]);
});

test('draws CJK paths in VDX and includes the font notice', () => {
  const result = svgToVdx(hangul);
  assert.equal(result.glyphCount,1);
  assert.ok(result.pathCount>0);
  assert.match(result.xml,/Xiaolai SC \/ Inkstick CJK/);
  assert.deepEqual(result.fallbacks,[]);
});

test('carries the font notice and visible appearance in editable Excalidraw', () => {
  const result = svgToExcalidraw(han);
  assert.ok(result.scene.elements.some(element=>element.type==='image'));
  assert.equal(Object.keys(result.scene.files).length,1);
  assert.equal(result.sidecar.notices.filter(note=>note.attributes['data-inkstick-cjk-license']==='true').length,1);
  assert.match(result.sidecar.notices[0].text,/Nozomi Seto/);
});

test('does not duplicate a packaged font notice already embedded in its SVG', () => {
  const source = drawing('<metadata data-inkstick-cjk-license="true">Font notice</metadata>'+label('庫'));
  const result = svgToExcalidraw(source);
  assert.equal(result.sidecar.notices.filter(note=>note.attributes['data-inkstick-cjk-license']==='true').length,1);
});

test('preserves the unavailable-font boundary for arbitrary or missing families', async () => {
  for (const family of ['Ambient Sans','Inkstick CJK DEAD','Inkstick CJK ../005E']) {
    const svg = drawing(label('庫',family));
    assert.throws(()=>svgToEps(svg),/needs a bundled/);
    await assert.rejects(svgToPdf(svg),/font.*unavailable/);
  }
});
