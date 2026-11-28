import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { svgToVdx } from '@inkstick/core';
import { dashVectorPath } from '../dist/render/vector-dashes.js';
import { readSvgPath } from '../dist/render/svg-path.js';

const outline = (body) => `<svg xmlns="http://www.w3.org/2000/svg" width="192" height="144">${body}</svg>`;
const root = xml => new DOMParser({ onError: (_, message) => assert.fail(message) })
  .parseFromString(xml, 'application/xml').documentElement;
const all = (node, tag) => Array.from(node.getElementsByTagName(tag));
const text = (node, tag) => all(node, tag)[0]?.textContent;
const coords = path => path.map(({ kind, end }) => [kind, ...end]);

test('VDX records both orthogonal fills through indexed native patterns and stop opacity', () => {
  const drawing = svgToVdx(outline(`
    <defs>
      <linearGradient id="across"><stop stop-color="red"/><stop offset="100%" stop-color="blue" stop-opacity=".5"/></linearGradient>
      <linearGradient id="down" x2="0" y2="100%"><stop stop-color="#008000"/><stop offset="1" stop-color="yellow"/></linearGradient>
    </defs>
    <rect x="15" y="15" width="45" height="40" fill="url(#across)" fill-opacity=".6"/>
    <rect x="80" y="20" width="70" height="80" fill="url(#down)"/>
  `));
  const document = root(drawing.xml);
  const shapes = all(document, 'Shape');
  assert.deepEqual(shapes.map(shape => text(shape, 'FillPattern')), ['27', '30']);
  const palette = all(document, 'ColorEntry').map(row => row.getAttribute('RGB'));
  assert.equal(palette[Number(text(shapes[0], 'FillForegnd'))], '#0000ff');
  assert.equal(palette[Number(text(shapes[0], 'FillBkgnd'))], '#ff0000');
  assert.equal(Number(text(shapes[0], 'FillForegndTrans')), 0.7);
  assert.equal(Number(text(shapes[1], 'FillBkgndTrans')), 0);
  assert.equal(drawing.pathCount, 2);
});

test('Measured dash phase repeats for each subpath and keeps interior corners', () => {
  assert.deepEqual(coords(dashVectorPath(readSvgPath('M10 20h15v15 M50 60h20'), [8, 4], 3)).slice(0, 8), [
    ['move', 10, 20], ['line', 15, 20], ['move', 19, 20], ['line', 25, 20], ['line', 25, 22],
    ['move', 25, 26], ['line', 25, 34], ['move', 50, 60],
  ]);
  const line = readSvgPath('M0 0h30');
  assert.deepEqual(dashVectorPath(line, [3, 8, 4], -9), dashVectorPath(line, [3, 8, 4, 3, 8, 4], -9));
  assert.strictEqual(dashVectorPath(line, [0, 0], 0), line);
});

test('Zero-length lit portions retain an explicit point for round caps', () => {
  assert.deepEqual(coords(dashVectorPath(readSvgPath('M0 0h12'), [0, 4], 0)), [
    ['move', 0, 0], ['line', 0, 0], ['move', 4, 0], ['line', 4, 0], ['move', 8, 0], ['line', 8, 0], ['move', 12, 0], ['line', 12, 0],
  ]);
  assert.throws(() => dashVectorPath(readSvgPath('M0 0h12'), [1e-8, 1e-9], 0), /period/);
});

test('VDX fills a dashed cubic from its intact contour and expands only the pen', () => {
  const drawing = svgToVdx(outline('<path d="M12 30C40 120 110 110 170 36Z" fill="#eee" stroke="red" stroke-dasharray="7 4" stroke-dashoffset="2"/>'));
  const shapes = all(root(drawing.xml), 'Shape');
  assert.equal(drawing.pathCount, 1);
  assert.equal(drawing.shapeCount, 2);
  assert.equal(all(shapes[0], 'NURBSTo').length, 1);
  assert.equal(text(shapes[0], 'LinePattern'), '0');
  assert.equal(all(shapes[1], 'NURBSTo').length, 0);
  assert.ok(all(shapes[1], 'MoveTo').length > 10);
  assert.equal(text(shapes[1], 'FillPattern'), '0');
  assert.deepEqual(drawing.fallbacks, []);
});

test('VDX dash expansion rejects negative lengths and scales the phase with the pen', () => {
  assert.throws(() => svgToVdx(outline('<path d="M0 0h100" stroke="red" stroke-dasharray="1 -2"/>')), /nonnegative/);
  const drawing = svgToVdx(outline('<path d="M8 35h58" fill="none" stroke="red" transform="scale(2)" stroke-dasharray="5 3" stroke-dashoffset="2"/>'));
  const shape = all(root(drawing.xml), 'Shape')[0];
  const global = row => Math.round((Number(text(shape, 'PinX')) + Number(text(row, 'X'))) * 96);
  assert.deepEqual(all(shape, 'MoveTo').slice(0, 3).map(global), [16, 28, 44]);
  assert.deepEqual(all(shape, 'LineTo').slice(0, 3).map(global), [22, 38, 54]);
});
