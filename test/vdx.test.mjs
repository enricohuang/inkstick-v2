import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inflateRawSync } from 'node:zlib';
import { DOMParser } from '@xmldom/xmldom';
import { render, svgToVdx, svgVdxViewport, vdxMimeType, vdxNamespace, maxVdxPageInches,
  extractDiagramMetadata } from '@inkstick/core';

const frame = (body, attributes = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="192" height="144" ${attributes}>${body}</svg>`;
const root = xml => new DOMParser({ onError: (_, message) => assert.fail(message) })
  .parseFromString(xml, 'application/xml').documentElement;
const all = (node, tag) => Array.from(node.getElementsByTagName(tag));
const text = (node, tag) => all(node, tag)[0]?.textContent;

test('VDX applies authored DPI to the unrounded SVG viewport', () => {
  const measured = svgVdxViewport(frame('', 'data-export-dpi="192"'));
  assert.deepEqual(measured, { width: 1, height: 0.75, dpi: 192, svgWidth: 192, svgHeight: 144, units: 'Visio inches' });
  const drawing = svgToVdx(frame('', 'data-export-dpi="192"'));
  assert.equal(drawing.mimeType, vdxMimeType);
  assert.equal(root(drawing.xml).namespaceURI, vdxNamespace);
  assert.equal(text(root(drawing.xml), 'PageHeight'), '0.75');
  assert.equal(text(root(drawing.xml), 'PageScale'), '1');
  assert.equal(text(root(drawing.xml), 'DrawingScale'), '1');
  assert.equal(maxVdxPageInches, 200);
  assert.throws(() => svgVdxViewport(frame('', 'data-export-dpi="0"')), /200 inches/);
  assert.throws(() => svgVdxViewport(frame('', 'data-export-dpi="0.9"')), /200 inches/);
});

test('VDX places normalized Béziers and closed lines in the reflected shape coordinate system', () => {
  const result = svgToVdx(frame('<g transform="translate(10 20)"><path d="M10 80C20 10 100 10 120 80Z" fill="none" stroke="red" stroke-width="2"/></g>'));
  const shape = all(root(result.xml), 'Shape')[0];
  const fromLocal = (x, y) => [(Number(text(shape, 'PinX')) + x) * 96,
    144 - (Number(text(shape, 'PinY')) + y) * 96].map(value => Math.round(value * 1e8) / 1e8);
  const point = element => fromLocal(Number(text(element, 'X')), Number(text(element, 'Y')));
  assert.deepEqual(point(all(shape, 'MoveTo')[0]), [20, 100]);
  const cubic = all(shape, 'NURBSTo')[0];
  assert.deepEqual(point(cubic), [130, 100]);
  const formula = text(cubic, 'E');
  assert.equal(all(cubic, 'E')[0].getAttribute('F'), formula);
  const [lastKnot, degree, xUnits, yUnits, x1, y1, knot1, weight1, x2, y2, knot2, weight2] = formula.slice(6, -1).split(',').map(Number);
  assert.deepEqual([lastKnot, degree, xUnits, yUnits, knot1, weight1, knot2, weight2], [1, 3, 1, 1, 0, 1, 0, 1]);
  assert.deepEqual(fromLocal(x1, y1), [30, 30]);
  assert.deepEqual(fromLocal(x2, y2), [110, 30]);
  assert.deepEqual(point(all(shape, 'LineTo')[0]), [20, 100]);
});

test('VDX records editable shape colors, cap and inverse alpha in numeric cells', () => {
  const image = svgToVdx(frame('<rect x="20" y="20" width="40" height="20" fill="#f003" fill-opacity=".6"/><line x1="10" y1="70" x2="150" y2="70" stroke="#0000ff80" stroke-linecap="square"/>'));
  const doc = root(image.xml), shapes = all(doc, 'Shape');
  assert.equal(image.pathCount, 2);
  assert.deepEqual(all(doc, 'ColorEntry').map(entry => entry.getAttribute('RGB')), ['#000000', '#ff0000', '#0000ff']);
  assert.equal(Number(text(shapes[0], 'FillForegndTrans')), 0.88);
  assert.equal(Number(text(shapes[1], 'LineColorTrans')), 1 - 128 / 255);
  assert.equal(text(shapes[1], 'LineCap'), '2');
});

test('VDX reuses the viewBox and glyph metrics of an already measured Class view', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const measured = await render('class Receipt', { renderer, metadata: true });
    const result = svgToVdx(measured.svg), doc = root(result.xml);
    assert.equal(result.width, measured.width / 96);
    assert.equal(result.height, measured.height / 96);
    assert.equal(result.glyphCount, 'Receipt'.length);
    assert.ok(all(doc, 'NURBSTo').length > 6);
    assert.ok(all(doc, 'Data1').some(row => row.textContent === 'Receipt'));
    assert.equal(all(doc, 'Shape').length, result.shapeCount);
    assert.match(text(doc, 'Desc'), /SIL OPEN FONT LICENSE/);
    const attached = result.xml.match(/Inkstick-Metadata-deflate-base64: ([A-Za-z0-9+/=]+)/);
    assert.deepEqual(JSON.parse(inflateRawSync(Buffer.from(attached[1], 'base64')).toString()), extractDiagramMetadata(measured.svg));
    assert.equal(svgToVdx(measured.svg).xml, result.xml);
  }
});

test('VDX escapes author strings so only internal geometry produces formulas', () => {
  const caption = 'Bill &amp; &lt;E F=&quot;unsafe&quot;&gt;';
  const result = svgToVdx(frame(`<title>Bill &amp; payment</title><desc>One &lt; two</desc><text x="12" y="50">${caption}</text>`));
  const doc = root(result.xml);
  assert.equal(text(doc, 'Title'), 'Bill & payment');
  assert.match(text(doc, 'Desc'), /^One < two/);
  assert.equal(text(doc, 'Data1'), 'Bill & <E F="unsafe">');
  assert.doesNotMatch(result.xml, / F="(?!NURBS\()/);
});

test('VDX refuses ambient resources and enforces static geometry', () => {
  for (const [body, reason] of [
    ['<image href="https://example.test/image.png"/>', /must be embedded/],
    ['<rect onclick="sample()" width="10" height="10"/>', /event handlers/],
    ['<text font-family="Unknown">Caption</text>', /snapshot font/],
    ['<style>rect { fill: red }</style>', /explicit measured attributes/],
    ['<path d="MInf 0"/>', /Malformed SVG path coordinate/],
  ]) assert.throws(() => svgToVdx(frame(body)), reason);
  assert.throws(() => svgToVdx('<!DOCTYPE svg>' + frame('')), /document types/);
  assert.equal(svgToVdx(frame('<g transform="scale(0)"><rect width="10" height="10"/></g>')).shapeCount, 0);
});
