import assert from 'node:assert/strict';
import { test } from 'node:test';
import { svgToLatex } from '@inkstick/core';

const frame = (body, attributes = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="192" height="144" ${attributes}>${body}</svg>`;
const clips = tex => [...tex.matchAll(/\\pgfusepath\{clip\}/g)];

test('Canvas transforms preserve nonuniform pen widths and native dash phase', () => {
  const drawing = svgToLatex(frame('<path d="M20 140h50" transform="scale(2 .5)" stroke="red" stroke-width="8" stroke-dasharray="5 3" stroke-dashoffset="3" fill="none"/>'));
  assert.equal(drawing.pathCount, 1);
  assert.deepEqual(drawing.assets, []);
  assert.ok(drawing.tex.includes('\\pgftransformcm{2}{0}{0}{0.5}{\\pgfpoint{0bp}{0bp}}'));
  assert.ok(drawing.tex.includes('\\pgfsetlinewidth{8bp}'));
  assert.ok(drawing.tex.includes('\\pgfsetdash{{5bp}{3bp}}{3bp}'));
});

test('Native scoped clips retain even-odd path winding and clip only their branch', () => {
  const drawing = svgToLatex(frame(`
    <defs><clipPath id="hole" clip-rule="evenodd"><path d="M16 24H90V94H16ZM36 44H70V74H36Z"/></clipPath></defs>
    <g clip-path="url(#hole)"><rect x="10" y="10" width="100" height="100" fill="#0088aa"/></g>
    <rect x="125" y="40" width="28" height="50" fill="black"/>
  `));
  assert.equal(drawing.pathCount, 2);
  assert.deepEqual(drawing.fallbacks, []);
  const sections = drawing.tex.split('\\begin{pgfscope}');
  assert.ok(sections[2].includes('\\pgfseteorule'));
  assert.ok(sections[2].includes('\\pgfusepath{clip}'));
  assert.ok(!sections[3].includes('\\pgfusepath{clip}'));
});

test('A nested SVG viewport clips overflow in its parent coordinate system', () => {
  const drawing = svgToLatex(frame('<svg x="112" y="25" width="48" height="46" viewBox="0 0 24 23"><rect x="-10" y="-10" width="50" height="50" fill="purple"/></svg>'));
  assert.equal(drawing.pathCount, 1);
  assert.equal(clips(drawing.tex).length, 2);
  assert.ok(drawing.tex.includes('\\pgfpathmoveto{\\pgfpoint{112bp}{25bp}}'));
  assert.ok(drawing.tex.includes('\\pgftransformcm{2}{0}{0}{2}{\\pgfpoint{112bp}{25bp}}'));
});

test('Object-box clip positions resolve against the original path before transforms', () => {
  const drawing = svgToLatex(frame(`
    <defs><clipPath id="box" clipPathUnits="objectBoundingBox"><rect x="25%" y="50%" width="50%" height="50%"/></clipPath></defs>
    <rect x="12" y="20" width="100" height="60" transform="translate(10 5)" clip-path="url(#box)"/>
  `));
  assert.equal(drawing.pathCount, 1);
  assert.ok(drawing.tex.includes('\\pgfpathmoveto{\\pgfpoint{47bp}{55bp}}'));
  assert.ok(drawing.tex.includes('\\pgfpathlineto{\\pgfpoint{97bp}{55bp}}'));
});

test('Normalized coordinates keep a large SVG inside TeX dimensions', () => {
  const large = '<svg xmlns="http://www.w3.org/2000/svg" width="24000" height="10000" data-export-dpi="240">' +
    '<path d="M19000 8000h4000" fill="none" stroke="black" stroke-width="20"/></svg>';
  const drawing = svgToLatex(large);
  assert.equal(drawing.width, 7200);
  assert.equal(drawing.height, 3000);
  assert.ok(drawing.tex.includes('\\pgfpathmoveto{\\pgfpoint{11083.33333333bp}{4666.66666667bp}}'));
  assert.throws(() => svgToLatex(frame('<path d="M20 20h40" stroke="red" stroke-width="-1"/>')), /stroke width must be nonnegative/);
});
