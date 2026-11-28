import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, fontFace, fontFamily, layoutGraph, renderSvg, renderText, rendererNames, validateModel } from '@inkstick/core';
import { fontExportName } from '../dist/font-export.js';

const bytes = await readFile(new URL('../assets/fonts/InkstickMono-Regular.ttf', import.meta.url));
const family = fontExportName(fontFace(bytes));
const fonts = { Ledger: fontFamily([bytes]) };
const rule = (text, scope = {}) => ({ selector: { target: 'qualifier', ...scope }, style: { text } });
const view = (options = {}, edge = {}) => diagram('class', { direction: 'right', ...options })
  .class('Depot', 'Depot', { stereotypes: [{ name: 'keyed', label: 'Inventory' }] }).class('Route')
  .connect('Depot', 'Route', 'association', { id: 'routes', sourceQualifiers: [{ name: 'bay', type: 'BayCode' }],
    targetQualifierLabel: 'dispatch window', ...edge }).build();

async function captions(model, renderer = 'inkstick') {
  const document = new DOMParser().parseFromString(await renderSvg(model, { renderer }), 'image/svg+xml');
  return Object.fromEntries(Array.from(document.getElementsByTagName('text')).map(row => [row.textContent, {
    family: row.getAttribute('font-family'), size: Number(row.getAttribute('font-size')), color: row.getAttribute('fill'),
  }]));
}

test('selects a captured face for typed keys and display captions in both drawing styles', async () => {
  for (const renderer of rendererNames) {
    const rows = await captions(view({ fonts, styleRules: [rule({ font: 'Ledger' })] }), renderer);
    assert.equal(rows['bay: BayCode'].family, family);
    assert.equal(rows['dispatch window'].family, family);
    assert.equal(rows['bay: BayCode'].size, 15);
    assert.notEqual(rows.Depot.family, family);
  }
});

test('applies an explicit end override while retaining other inherited properties', async () => {
  const rows = await captions(view({ fonts, styleRules: [rule({ font: 'Ledger', size: 22, color: '#14294d' })] }, {
    targetQualifierTextStyle: { font: 'mono', size: 25, wrapWidth: 0 },
  }));
  assert.deepEqual(rows['bay: BayCode'], { family, size: 22, color: '#14294d' });
  assert.deepEqual(rows['dispatch window'], { family: 'Inkstick Mono', size: 25, color: '#14294d' });
});

test('scopes a qualifier rule to the owning node identity', async () => {
  const rows = await captions(view({ styleRules: [rule({ font: 'mono', size: 30, wrapWidth: 0 }, { id: 'Depot' }),
    rule({ font: 'mono', size: 40 }, { id: 'routes' })] }));
  assert.equal(rows['bay: BayCode'].size, 30);
  assert.equal(rows['dispatch window'].size, 15);
});

test('matches owner stereotype identity and lets an ID-qualified rule win', async () => {
  const rows = await captions(view({ styleRules: [rule({ color: '#345678' }, { id: 'Depot' }),
    rule({ color: '#214365', font: 'mono' }, { stereotype: 'keyed' }),
    rule({ size: 32 }, { stereotype: 'Inventory' })] }));
  assert.deepEqual(rows['bay: BayCode'], { family: 'Inkstick Mono', size: 15, color: '#345678' });
  assert.equal(rows['dispatch window'].family, 'Kalam');
});

test('keeps qualifier text separate from the classifier compartment typography', async () => {
  const rows = await captions(view({ styleRules: [{ selector: { target: 'element' }, style: { text: { font: 'mono' } } }] }));
  assert.equal(rows.Depot.family, 'Inkstick Mono');
  assert.equal(rows['bay: BayCode'].family, 'Kalam');
});

test('reserves styled qualifier geometry and keeps the route attached on each layout axis', async () => {
  const directions = { down: 'south', up: 'north', right: 'east', left: 'west' };
  const plain = await layoutGraph(view());
  for (const [direction, side] of Object.entries(directions)) {
    const model = view({ direction, fonts, styleRules: [rule({ font: 'Ledger', size: 31 })] });
    const layout = await layoutGraph(model);
    const q = layout.qualifiers[0];
    assert.equal(q.side, side);
    assert.ok(q.width > plain.qualifiers[0].width);
    assert.ok(q.height > plain.qualifiers[0].height);
    const tip = { north: [q.x + q.width / 2, q.y], south: [q.x + q.width / 2, q.y + q.height],
      east: [q.x + q.width, q.y + q.height / 2], west: [q.x, q.y + q.height / 2] }[side];
    const edge = layout.edges[0];
    assert.equal(edge.edge.from, 'Depot');
    assert.equal(edge.edge.to, 'Route');
    assert.ok(Math.abs(tip[0] - edge.points[0].x) < 0.00001);
    assert.ok(Math.abs(tip[1] - edge.points[0].y) < 0.00001);
  }
});

test('preserves directed association markers while applying an endpoint-specific face', async () => {
  const model = view({}, { kind: 'association', navigation: 'target', sourceQualifierTextStyle: { font: 'mono' } });
  const svg = await renderSvg(model);
  assert.match(svg, /data-edge="routes" data-kind="association" data-source-marker="none" data-target-marker="open"/);
  assert.deepEqual(model.edges[0].sourceQualifiers, [{ name: 'bay', type: 'BayCode' }]);
});

test('preserves ordered qualifier fields and wraps a display caption with its chosen face', async () => {
  const model = view({ styleRules: [rule({ font: 'mono' })] }, {
    sourceQualifiers: [{ name: 'region' }, { name: 'day' }], targetQualifierTextStyle: { wrapWidth: 85 },
  });
  const layout = await layoutGraph(model);
  assert.deepEqual(layout.qualifiers[0].lines, ['region', 'day']);
  assert.deepEqual(layout.qualifiers[1].lines, ['dispatch', 'window']);
  assert.ok(layout.qualifiers[1].height >= 68);
});

test('shapes inline Creole font spans in a styled qualifier caption', async () => {
  const rows = await captions(view({ fonts, textFormat: 'creole', styleRules: [rule({ font: 'mono' })] }, {
    targetQualifierLabel: '<font:Ledger>Notice R112</font>',
  }));
  assert.equal(rows['Notice R112'].family, family);
});

test('reports unresolved end fonts at their own canonical model locations', () => {
  const model = view();
  const edge = { ...model.edges[0], sourceQualifierTextStyle: { font: 'Unknown' }, targetQualifierTextStyle: { font: 'Unknown' } };
  assert.deepEqual(validateModel({ ...model, edges: [edge] }).diagnostics.map(({ code, path }) => [code, path]), [
    ['font-unregistered', 'edges.0.sourceQualifierTextStyle.font'], ['font-unregistered', 'edges.0.targetQualifierTextStyle.font'],
  ]);
});

test('requires a qualifier on an end with an explicit text style', () => {
  const model = view();
  const edge = { ...model.edges[0], targetQualifierLabel: undefined, targetQualifierTextStyle: { font: 'mono' } };
  assert.deepEqual(validateModel({ ...model, edges: [edge] }).diagnostics.map(({ code, path }) => [code, path]), [
    ['qualifier-style-orphan', 'edges.0.targetQualifierTextStyle'],
  ]);
});

test('retains seeded unstyled SVG and terminal cells for inactive or visual-only rules', async () => {
  const inactive = view({ styleRules: [rule({ font: 'mono' }, { diagram: 'object' })] });
  assert.equal(await renderSvg(inactive), await renderSvg(view()));
  const visual = view({ styleRules: [rule({ font: 'mono', size: 35 })] });
  assert.equal((await renderText(visual)).text, (await renderText(view())).text);
});
