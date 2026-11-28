import assert from 'node:assert/strict';
import { test } from 'node:test';
import { svgToPdf } from '@inkstick/core';

const svg = (body, width = 160, height = 120) => `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${body}</svg>`;
const snapshot = body => 'data:image/svg+xml;base64,' + Buffer.from(svg(body, 20, 20)).toString('base64');
const image = (href, x, y, width = 40, height = 40, fields = '') =>
  `<image href="${href}" x="${x}" y="${y}" width="${width}" height="${height}" ${fields}/>`;
const pdf = async body => (await svgToPdf(svg(body))).toString('latin1');
const stamp = color => '<defs><clipPath id="cut"><rect width="10" height="20"/></clipPath>' +
  `<path id="mark" d="M0 0H20V20H0z" fill="${color}"/></defs><use href="#mark" clip-path="url(#cut)"/>`;
const filter = '<defs><filter id="soft" x="0" y="0" width="1" height="1"><feGaussianBlur stdDeviation="1"/></filter></defs>' +
  '<rect x="4" y="4" width="12" height="12" fill="green" filter="url(#soft)"/>';

test('ordinary embedded SVG uses vectors and local clip resources', async () => {
  const result = await pdf(image(snapshot(stamp('red')), 12, 15, 40, 40, 'transform="translate(4 3)"'));
  assert.match(result, /\/MediaBox \[0 0 120 90\]/);
  assert.doesNotMatch(result, /\/Subtype \/Image/);
});

test('cloned IDs keep repeated embedded drawings independent from the surrounding document', async () => {
  const parent = '<defs><path id="mark" fill="black" d="M0 0H5V5H0z"/>' +
    '<path id="inkstick-pdf-resource-1-mark" d="M0 0H1V1H0z"/></defs><use href="#mark"/>';
  const scene = parent + image(snapshot(stamp('red')), 12, 15) + image(snapshot(stamp('blue')), 72, 15);
  const result = await pdf(scene);
  assert.equal(result, await pdf(scene));
  assert.doesNotMatch(result, /\/Subtype \/Image|data:image\/svg/);
});

test('the embedded viewport uses its authored size with local selectable text', async () => {
  const caption = '<text x="2" y="10" font-family="Inkstick Mono" font-size="5">Bay 19</text>';
  const result = await pdf(image(snapshot(caption), 11, 43, 84, 30, 'preserveAspectRatio="xMinYMin meet"'));
  assert.match(result, /InkstickMono-Regular/);
  assert.doesNotMatch(result, /\/Subtype \/Image/);
});

test('complex embedded effects rasterize only their authored viewport', async () => {
  const scene = '<rect width="70" height="40" fill="blue"/>' + image(snapshot(filter), 20, 25, 50, 35) +
    '<text x="80" y="50">Retain this caption</text>';
  const result = await pdf(scene);
  assert.match(result, /\/Subtype \/Image/);
  assert.match(result, /\/Width 50\n\/Height 35/);
  assert.match(result, /\/FontFile2/);
  assert.equal(result, await pdf(scene));
});

test('captured SVG effects obey per-image pixel bounds', async () => {
  await assert.rejects(pdf(image(snapshot(filter), 0, 0, 1001, 1000)), /pixel budget/);
  await assert.rejects(pdf(image(snapshot(filter), 0, 0, 0, 20)), /pixel budget/);
  await assert.rejects(pdf(filter), /does not support SVG filter in the diagram scene/);
});

test('SVG media buffers require canonical encoding and local dependencies', async () => {
  await assert.rejects(pdf(image('data:image/svg+xml;base64,YWJj=', 3, 4)), /canonical Base64/);
  const external = snapshot('<a href="https://example.org/private"><rect width="10" height="10"/></a>');
  await assert.rejects(pdf(image(external, 3, 4)), /references must stay inside/);
  const injected = snapshot('<style>@font-face{font-family:Ambient}</style><text x="2" y="3">Caption</text>');
  await assert.rejects(pdf(image(injected, 3, 4)), /cannot import CSS or fonts/);
});

test('alpha hexadecimal paints retain vector graphics state on both paint paths', async () => {
  const direct = await pdf('<rect width="75" height="32" fill="#ff000080"/>');
  const css = await pdf('<rect width="75" height="32" style="fill:#ff000080"/>');
  for (const result of [direct, css]) {
    assert.match(result, /\/ca 0\.501961/);
    assert.doesNotMatch(result, /\/Subtype \/Image/);
  }
});
