import assert from 'node:assert/strict';
import { test } from 'node:test';
import { svgToEps } from '@inkstick/core';

const frame = body => `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="120">${body}</svg>`;
const target = '<rect x="30" y="20" width="80" height="60" fill="url(#ink)"/>';
const stops = colors => colors.map(([at, color]) => `<stop offset="${at}" stop-color="${color}"/>`).join('');
const linear = (stops, fields = '') => `<linearGradient id="ink" ${fields}>${stops}</linearGradient>`;
const scene = (paint, body = target) => frame(`<defs>${paint}</defs>${body}`);
const endpoints = stops([[0, 'red'], [1, 'blue']]);

function native(eps, type) {
  assert.match(eps, new RegExp(`/ShadingType ${type}\\b`));
  assert.match(eps, />> shfill/);
  assert.doesNotMatch(eps, /\/ImageType/);
}

test('the default gradient lives in the filled outline coordinate system', () => {
  const eps = svgToEps(scene(linear(endpoints)));
  native(eps, 2);
  assert.match(eps, /clip newpath \[80 0 0 60 30 20\] concat/);
  assert.match(eps, /\/Coords \[0 0 1 0\]/);
});

test('user-space lengths respect viewport axes and transform order', () => {
  const eps = svgToEps(scene(linear(endpoints, 'gradientUnits="userSpaceOnUse" x1="10%" y1="25%" x2="85%" y2="75%" gradientTransform="translate(3 5) scale(2)"')));
  native(eps, 2);
  assert.match(eps, /\[2 0 0 2 3 5\] concat/);
  assert.match(eps, /\/Coords \[16 30 136 90\]/);
});

test('coincident stops keep a hard transition inside stitched shading', () => {
  const colors = stops([[0, 'red'], ['50%', 'white'], ['40%', 'black'], [1, 'blue']]);
  const eps = svgToEps(scene(linear(colors)));
  native(eps, 2);
  assert.match(eps, /\/FunctionType 3/);
  assert.match(eps, /\/C0 \[1 0 0\] \/C1 \[1 1 1\]/);
  assert.match(eps, /\/C0 \[0 0 0\] \/C1 \[0 0 1\]/);
  assert.match(eps, /\/Bounds \[0\.5\] \/Encode \[0 1 0 1\]/);
});

test('radial gradients map the focus and center to three-component circles', () => {
  const shade = `<radialGradient id="ink" cx=".5" cy=".6" r=".4" fx=".45" fy=".55">${endpoints}</radialGradient>`;
  const eps = svgToEps(scene(shade));
  native(eps, 3);
  assert.match(eps, /\/Coords \[0\.45 0\.55 0 0\.5 0\.6 0\.4\]/);
});

test('local gradient templates share stops and preserve target geometry', () => {
  const shared = `<linearGradient id="swatch" color="green">${stops([[0, 'currentColor'], [1, 'blue']])}</linearGradient>`;
  const receipt = '<linearGradient id="ink" href="#swatch" x1="20%" y2="100%"/>';
  const eps = svgToEps(scene(shared + receipt));
  native(eps, 2);
  assert.match(eps, /\/Coords \[0\.2 0 1 1\]/);
  assert.match(eps, /\/C0 \[0 0\.5019607843137255 0\]/);
  const cycle = '<linearGradient id="ink" href="#other"/><linearGradient id="other" href="#ink"/>';
  assert.throws(() => svgToEps(scene(cycle)), /cyclic gradient/);
  assert.throws(() => svgToEps(scene(linear(endpoints, 'gradientUnits="unknown"'))), /gradientUnits/);
  assert.throws(() => svgToEps(scene(linear(endpoints, 'spreadMethod="unknown"'))), /spreadMethod/);
});

test('degenerate and empty gradients preserve the appropriate solid fill or stroked outline', () => {
  const single = svgToEps(scene(linear(stops([[0.4, 'orange']]))));
  assert.match(single, /1 0\.6470588235294118 0 setrgbcolor fill/);
  assert.doesNotMatch(single, /shfill|\/ImageType/);
  const degenerate = svgToEps(scene(linear(endpoints, 'x2="0"')));
  assert.match(degenerate, /0 0 1 setrgbcolor fill/);
  const missing = svgToEps(scene(linear(''), target.replace('/>', ' stroke="green"/>')));
  assert.match(missing, /0 0\.5019607843137255 0 setrgbcolor[^\n]+stroke/);
  assert.doesNotMatch(missing, /shfill|\/ImageType|setrgbcolor fill/);
});

test('a gradient pen keeps dash geometry and SVG paint order', () => {
  const body = '<path d="M35 30L80 20L120 70Z" fill="white" stroke="url(#ink)" stroke-width="5" ' +
    'stroke-dasharray="3 2" paint-order="stroke fill"/>';
  const eps = svgToEps(scene(linear(endpoints), body));
  native(eps, 2);
  assert.match(eps, /\[3 2\] 0 setdash strokepath clip newpath/);
  assert.ok(eps.indexOf('>> shfill') < eps.indexOf('1 1 1 setrgbcolor fill'));
});

test('alpha and repeating spreads preserve their own bounded image regions', () => {
  const translucent = endpoints.replace('stop-color="blue"','stop-color="blue" stop-opacity=".5"');
  for (const paint of [linear(translucent), linear(endpoints, 'spreadMethod="repeat" x2="25%"'),
    `<radialGradient id="ink" fr=".1">${endpoints}</radialGradient>`]) {
    const eps = svgToEps(scene(paint));
    assert.match(eps, /Inkstick-Compositing-Islands: 1/);
    assert.match(eps, /\/ImageType/);
    assert.doesNotMatch(eps, /shfill/);
  }
});
