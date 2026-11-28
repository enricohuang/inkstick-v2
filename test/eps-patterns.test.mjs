import assert from 'node:assert/strict';
import { test } from 'node:test';
import { svgToEps } from '@inkstick/core';

const scene = (pattern, shape = '<rect width="80" height="45" fill="url(#swatch)"/>') =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="100"><defs>${pattern}</defs>${shape}</svg>`;
const tile = (body = '<circle cx="3" cy="4" r="2" fill="red"/>', options = '') =>
  `<pattern id="swatch" patternUnits="userSpaceOnUse" width="12" height="15" ${options}>${body}</pattern>`;

test('opaque tiled dots use a device-independent Type 1 paint procedure', () => {
  const eps = svgToEps(scene(tile()));
  assert.equal(eps, svgToEps(scene(tile())));
  assert.match(eps, /\/PatternType 1 \/PaintType 1 \/TilingType 1/);
  assert.match(eps, /\/BBox \[0 0 12 15\] \/XStep 12 \/YStep 15/);
  assert.match(eps, /\/PaintProc \{ pop[\s\S]*?1 0 0 setrgbcolor fill[\s\S]*?makepattern setpattern fill/);
  assert.doesNotMatch(eps, /\/ImageType/);
});

test('tile origin and explicit transformation compose before replication', () => {
  const eps = svgToEps(scene(tile(undefined, 'x="7" y="3" patternTransform="translate(2 1) scale(2)"')));
  assert.match(eps, />> \[2 0 0 2 16 7\] makepattern setpattern/);
});

test('tile viewBox and resource color apply in the resource coordinate system', () => {
  const hatch = '<path d="M0 0L6 5" fill="none" stroke="currentColor"/>';
  const pattern = tile(hatch, 'viewBox="0 0 6 5" color="blue" preserveAspectRatio="none"');
  const eps = svgToEps(scene(pattern, '<rect width="80" height="45" color="red" fill="url(#swatch)"/>'));
  assert.match(eps, /\/PaintProc \{ pop\n\[2 0 0 3 0 0\] concat/);
  assert.match(eps, /0 0 1 setrgbcolor[^\n]+stroke/);
});

test('a tiled pen uses the authored stroke and stays ahead of an opaque fill', () => {
  const shape = '<rect width="90" height="90" fill="white" stroke="url(#swatch)" ' +
    'stroke-width="7" stroke-dasharray="6 3" paint-order="stroke fill"/>';
  const eps = svgToEps(scene(tile(), shape));
  assert.match(eps, /makepattern setpattern 7 setlinewidth[^\n]+\[6 3\] 0 setdash stroke/);
  assert.ok(eps.indexOf('makepattern setpattern') < eps.indexOf('1 1 1 setrgbcolor fill'));
});

test('alpha inside a tile uses a bounded composite', () => {
  const eps = svgToEps(scene(tile('<rect width="8" height="8" fill="red" opacity=".65"/>')));
  assert.match(eps, /Inkstick-Compositing-Islands: 1/);
  assert.match(eps, /\/ImageType 1/);
  assert.doesNotMatch(eps, /makepattern/);
});

test('SVG resources reject cycles, non-user-space and invalid tile areas', () => {
  const cyclic = '<rect width="8" height="8" fill="url(#swatch)"/>';
  assert.throws(() => svgToEps(scene(tile(cyclic))), /cyclic pattern/);
  assert.throws(() => svgToEps(scene(tile().replace('userSpaceOnUse', 'objectBoundingBox'))), /userSpaceOnUse/);
  assert.throws(() => svgToEps(scene(tile().replace('width="12"', 'width="0"'))), /positive/);
});

test('repeat cells preserve the shape seed already expressed in measured geometry', () => {
  const strokes = v => `<path d="M0 ${v}L12 ${v + 4}" stroke="blue" fill="none"/>`;
  const seedA = svgToEps(scene(tile(strokes(2))));
  const seedB = svgToEps(scene(tile(strokes(6))));
  assert.notEqual(seedA, seedB);
  assert.match(seedA, /0 2 moveto\n12 6 lineto/);
  assert.match(seedB, /0 6 moveto\n12 10 lineto/);
});


test('an unused paint resource has no effect on surrounding vectors', () => {
  for (const setting of ['stroke-opacity="0"', 'stroke-width="0"']) {
    const input = scene(tile(), `<rect width="100" height="30" fill="green" stroke="url(#missing)" ${setting}/>`);
    const eps = svgToEps(input);
    assert.match(eps, /setrgbcolor fill/);
    assert.doesNotMatch(eps, /makepattern|\/ImageType/);
  }
});
