import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { svgToVdx } from '@inkstick/core';

const frame = body => `<svg xmlns="http://www.w3.org/2000/svg" width="192" height="144" viewBox="0 0 192 144">${body}</svg>`;
const root = xml => new DOMParser({ onError: (_, message) => assert.fail(message) })
  .parseFromString(xml, 'application/xml').documentElement;
const all = (node, tag) => Array.from(node.getElementsByTagName(tag));
const png = shape => Buffer.from(all(shape, 'ForeignData')[0].textContent, 'base64');
const dimensions = bytes => [bytes.readUInt32BE(16), bytes.readUInt32BE(20)];

test('VDX preserves paint order and native siblings around a transparent group', () => {
  const drawing = svgToVdx(frame(`
    <rect x="9" y="12" width="110" height="80" fill="yellow"/>
    <g transform="translate(20 30)" opacity=".5">
      <rect width="50" height="40" fill="red"/><rect x="21" y="18" width="46" height="36" fill="blue"/>
    </g>
    <path d="M120 112h40" stroke="black" fill="none"/>
  `));
  assert.equal(drawing.pathCount, 2);
  const shapes = all(root(drawing.xml), 'Shape');
  assert.deepEqual(shapes.map(shape => [shape.getAttribute('ID'), shape.getAttribute('Type')]),
    [['1', 'Shape'], ['2', 'Foreign'], ['3', 'Shape']]);
  const bytes = png(shapes[1]);
  assert.equal(bytes.subarray(0, 8).toString('hex'), '89504e470d0a1a0a');
  assert.deepEqual(drawing.fallbacks, [{ shapeId: 2, reason: 'atomic or group opacity',
    bounds: { x: 18, y: 28, width: 71, height: 58 }, bytes: bytes.length }]);
  assert.deepEqual(dimensions(bytes), [142, 116]);
});

test('VDX kept rect-contained paths native and isolates a crossing curved clip', () => {
  const drawing = svgToVdx(frame(`
    <defs>
      <clipPath id="tile"><rect x="12" y="16" width="80" height="60"/></clipPath>
      <clipPath id="arc"><circle cx="132" cy="70" r="35"/></clipPath>
    </defs>
    <g clip-path="url(#tile)"><rect x="20" y="24" width="50" height="40" fill="purple"/></g>
    <rect x="93" y="30" width="79" height="82" clip-path="url(#arc)" fill="red"/>
  `));
  assert.equal(drawing.pathCount, 1);
  assert.equal(drawing.shapeCount, 2);
  assert.equal(drawing.fallbacks[0].reason, 'crossing or nonrectangular clip');
  assert.ok(drawing.fallbacks[0].bounds.width < 85);
});

test('VDX rasterizes reused branches at the instance and rolls back partial native paths', () => {
  const drawing = svgToVdx(frame(`
    <defs><symbol id="stamp" viewBox="0 0 42 42"><rect width="35" height="30"/>
      <g opacity=".4"><circle cx="26" cy="24" r="13" fill="red"/></g></symbol></defs>
    <use href="#stamp" x="15" y="42" width="42" height="42"/>
    <use href="#stamp" x="85" y="20" width="42" height="42"/>
    <circle cx="155" cy="95" r="20" fill="green"/>
  `));
  assert.equal(drawing.pathCount, 1);
  assert.equal(drawing.shapeCount, 3);
  assert.deepEqual(drawing.fallbacks.map(({ shapeId, reason, bounds }) => [shapeId, reason, bounds.x, bounds.y]), [
    [1, 'atomic or group opacity in local instance', 13, 40],
    [2, 'atomic or group opacity in local instance', 83, 18],
  ]);
});

test('VDX reports representation limits while preserving even-odd native contours', () => {
  const drawing = svgToVdx(frame(`
    <defs><linearGradient id="diagonal" x2="1" y2="1"><stop stop-color="red"/><stop offset="1" stop-color="blue"/></linearGradient></defs>
    <rect x="10" y="10" width="30" height="30" fill="url(#diagonal)"/>
    <path d="M50 10h30v20h-30ZM59 15h10v10h-10Z" fill="red"/>
    <path d="M100 10h40v30h-40ZM105 17h20v16h-20Z" fill="blue" fill-rule="evenodd"/>
    <path d="M30 90L70 50L110 90" fill="none" stroke="red" stroke-width="6" stroke-linejoin="bevel"/>
  `));
  assert.deepEqual(drawing.fallbacks.map(item => item.reason),
    ['resource paint or anisotropic pen', 'compound nonzero fill', 'pen joins unavailable in legacy VDX']);
  assert.equal(drawing.pathCount, 1);
  assert.equal(all(all(root(drawing.xml), 'Shape')[2], 'MoveTo').length, 2);
});

test('VDX keeps a branch with an uncertain effect region in a page-sized island', () => {
  const drawing = svgToVdx(frame(`
    <defs><filter id="glow" x="-.5" y="-.5" width="2" height="2"><feGaussianBlur stdDeviation="4"/><feOffset dx="12" dy="8"/></filter></defs>
    <rect x="20" y="50" width="90" height="42" fill="red" filter="url(#glow)"/>
    <rect x="150" y="14" width="24" height="24" fill="green"/>
  `), { rasterScale: 1 });
  assert.deepEqual(drawing.fallbacks[0].bounds, { x: 0, y: 0, width: 192, height: 144 });
  assert.deepEqual(dimensions(png(all(root(drawing.xml), 'Shape')[0])), [192, 144]);
  assert.equal(drawing.pathCount, 1);
  assert.equal(drawing.fallbacks[0].reason, 'mask, filter or blend');
});

test('VDX embeds a local image and bounds nested text without disturbing native ink', () => {
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><rect width="20" height="20" fill="#088"/></svg>');
  const source = frame(`
    <image x="12" y="19" width="30" height="30" href="data:image/svg+xml;base64,${svg.toString('base64')}"/>
    <text x="25" y="98"><tspan>One</tspan><tspan>Two</tspan></text>
    <path d="M130 110h25" fill="none" stroke="black"/>
  `);
  const large = svgToVdx(source, { rasterScale: 2 }), small = svgToVdx(source, { rasterScale: 1 });
  assert.deepEqual(large.fallbacks.map(item => item.reason), ['embedded artwork', 'nested text layout']);
  assert.equal(large.pathCount, 1);
  assert.equal(large.glyphCount, 0);
  assert.deepEqual(dimensions(png(all(root(large.xml), 'Shape')[0])), [68, 68]);
  assert.deepEqual(dimensions(png(all(root(small.xml), 'Shape')[0])), [34, 34]);
  assert.deepEqual(large.fallbacks.map(item => item.bounds), small.fallbacks.map(item => item.bounds));
});

test('VDX validates local references and fonts before any atomic fallback', () => {
  assert.throws(() => svgToVdx(frame('<g opacity=".5"><text font-family="Ambient">Unknown</text></g>')), /snapshot font/);
  assert.throws(() => svgToVdx(frame('<text><tspan font-family="Ambient">Unknown</tspan></text>')), /snapshot font/);
  assert.throws(() => svgToVdx(frame('<defs><g id="g"><use href="#g"/></g></defs><g opacity=".5"><use href="#g"/></g>')), /cyclic/);
  assert.throws(() => svgToVdx(frame('<g opacity=".5"><rect width="20" height="20" fill="url(#absent)"/></g>')), /resolve locally/);
  const internal = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20"><use href="#absent"/></svg>');
  assert.throws(() => svgToVdx(frame(`<image width="20" height="20" href="data:image/svg+xml;base64,${internal.toString('base64')}"/>`)), /resolve locally/);
});

test('VDX protects pixel budgets and leaves vector dimensions invariant across raster scales', () => {
  for (const rasterScale of [0, NaN, 8.5]) assert.throws(() => svgToVdx(frame(''), { rasterScale }), /rasterScale/);
  const oversized = '<svg xmlns="http://www.w3.org/2000/svg" width="4000" height="4000"><rect width="4000" height="4000" opacity=".5"/></svg>';
  assert.throws(() => svgToVdx(oversized), /16 million pixels/);
  const v = frame('<rect x="10" y="10" width="100" height="80" fill="blue"/>');
  assert.equal(svgToVdx(v, { rasterScale: 2 }).xml, svgToVdx(v, { rasterScale: 1 }).xml);
});
