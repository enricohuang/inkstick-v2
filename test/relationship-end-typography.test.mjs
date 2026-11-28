import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, fontFace, fontFamily, layoutGraph, renderSvg, renderText, rendererNames } from '@inkstick/core';
import { fontExportName } from '../dist/font-export.js';
import { registeredRelationshipExample } from '../examples/registered-font-diagrams.mjs';

const bytes = await readFile(new URL('../assets/fonts/InkstickMono-Regular.ttf', import.meta.url));
const family = fontExportName(fontFace(bytes));
const fonts = { Register: fontFamily([bytes]) };
const rule = (text, selector = {}) => ({ selector: { target: 'edge', ...selector }, style: { text } });
const view = (options = {}, edge = {}) => diagram('class', { fonts, direction: 'right', ...options })
  .class('Release').class('Receipt').connect('Release', 'Receipt', 'association', {
    id: 'handoff', label: 'confirms', sourceRole: 'issuer', targetMultiplicity: '1', ...edge,
  }).build();

async function drawing(model, renderer = 'inkstick') {
  const svg = await renderSvg(model, { renderer });
  const xml = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const rows = Object.fromEntries(Array.from(xml.getElementsByTagName('text')).map(row => [row.textContent, row]));
  const reading = Array.from(xml.getElementsByTagName('g')).find(group => group.hasAttribute('data-label-direction'));
  return { svg, rows, reading };
}

test('shares a captured edge face with simple roles and multiplicities in both styles', async () => {
  const model = view({}, { style: { text: { font: 'Register', size: 21 } } });
  for (const renderer of rendererNames) {
    const { rows } = await drawing(model, renderer);
    for (const name of ['confirms', 'issuer', '1']) {
      assert.equal(rows[name].getAttribute('font-family'), family);
      assert.equal(rows[name].getAttribute('font-size'), '21');
    }
  }
});

test('shares a selected rule with the two fields of each paired end caption', async () => {
  const model = view({ styleRules: [rule({ font: 'Register', color: '#365781' })] }, {
    sourceEndLabels: { primary: 'Released', secondary: '7' }, targetEndLabels: { primary: '2', secondary: 'acknowledged' },
  });
  const { rows } = await drawing(model);
  for (const name of ['Released', '7', '2', 'acknowledged']) {
    assert.equal(rows[name].getAttribute('font-family'), family);
    assert.equal(rows[name].getAttribute('fill'), '#365781');
  }
});

test('applies edge identity scope to the canonical caption and both end captions', async () => {
  const model = view({ styleRules: [rule({ font: 'Register' }, { id: 'handoff' }), rule({ font: 'mono' }, { id: 'different' })] });
  const { rows } = await drawing(model);
  for (const label of ['confirms', 'issuer', '1']) assert.equal(rows[label].getAttribute('font-family'), family);
});

test('applies local text after edge rules while preserving inherited size', async () => {
  const model = view({ styleRules: [rule({ font: 'Register', size: 20 })] }, { style: { text: { font: 'mono' } } });
  const { rows } = await drawing(model);
  assert.equal(rows.issuer.getAttribute('font-family'), 'Inkstick Mono');
  assert.equal(rows.issuer.getAttribute('font-size'), '20');
});

test('measures wrapped end rows separately and keeps their decorated geometry', async () => {
  const model = view({}, { sourceEndLabels: { primary: 'release ready', secondary: '4' },
    style: { text: { font: 'mono', size: 26, wrapWidth: 120 } }, navigation: 'both' });
  const layout = await layoutGraph(model);
  const primary = layout.edges[0].labels.find(label => label.position === 'source-primary');
  const secondary = layout.edges[0].labels.find(label => label.position === 'source-secondary');
  assert.deepEqual(primary.lines, ['release', 'ready']);
  assert.ok(primary.height > secondary.height);
  assert.ok(primary.y + primary.height < secondary.y || primary.x + primary.width < secondary.x);
  const { svg } = await drawing(model);
  assert.match(svg, /data-association-mark="source" data-mark="open"/);
  assert.match(svg, /data-association-mark="target" data-mark="open"/);
});

test('keeps a nonmatching typography rule from changing seeded end geometry', async () => {
  const unrelated = view({ styleRules: [rule({ font: 'Register', size: 40 }, { kind: 'composition' })] });
  assert.equal(await renderSvg(unrelated), await renderSvg(view()));
});

test('honors a Creole font span in one half of a paired caption', async () => {
  const model = view({ textFormat: 'creole' }, { sourceEndLabels: { primary: '<font:Register>Printed</font>', secondary: '3' },
    style: { text: { font: 'mono' } } });
  const { rows } = await drawing(model);
  assert.equal(rows.Printed.getAttribute('font-family'), family);
  assert.equal(rows['3'].getAttribute('font-family'), 'Inkstick Mono');
});

test('paints the reading triangle and selected lettering with the same color', async () => {
  const model = view({ styleRules: [rule({ color: '#4c3581' })] }, { labelDirection: 'source' });
  const { rows, reading } = await drawing(model);
  assert.equal(reading.getAttribute('data-label-direction'), 'source');
  assert.equal(rows.confirms.getAttribute('fill'), '#4c3581');
  assert.ok(Array.from(reading.getElementsByTagName('path')).some(path => path.getAttribute('fill') === '#4c3581'));
});

test('resolves the reading triangle and caption against the same page paint', async () => {
  const color = { kind: 'conditional-color', light: '#201636', dark: '#f1eef6' };
  const model = view({ pageStyle: { background: '#222222' } }, { labelDirection: 'target', style: { text: { color } } });
  const { rows, reading } = await drawing(model);
  assert.equal(rows.confirms.getAttribute('fill'), '#f1eef6');
  assert.ok(Array.from(reading.getElementsByTagName('path')).some(path => path.getAttribute('fill') === '#f1eef6'));
});

test('keeps the authored reading color when the triangle is the only central annotation', async () => {
  const model = view({ styleRules: [rule({ color: '#15384a' })] }, { label: undefined, labelDirection: 'target' });
  const { reading } = await drawing(model);
  assert.ok(Array.from(reading.getElementsByTagName('path')).some(path => path.getAttribute('fill') === '#15384a'));
});

test('keeps qualifier typography independent of the relationship face and terminal sizing', async () => {
  const styled = view({}, { sourceQualifierLabel: 'batch', sourceQualifierTextStyle: { font: 'mono' }, style: { text: { font: 'Register' } } });
  const { rows } = await drawing(styled);
  assert.equal(rows.issuer.getAttribute('font-family'), family);
  assert.equal(rows.batch.getAttribute('font-family'), 'Inkstick Mono');
  const ordinary = view({}, { sourceQualifierLabel: 'batch' });
  assert.equal((await renderText(styled)).text, (await renderText(ordinary)).text);
});

test('renders the complete shipped relationship example with the chosen face', async () => {
  const { rows } = await drawing(await registeredRelationshipExample());
  for (const label of ['signs receipt', 'issuer', '1', 'signed copy']) assert.equal(rows[label].getAttribute('font-family'), family);
});
