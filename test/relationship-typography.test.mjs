import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, fontFace, fontFamily, layoutGraph, renderSvg, renderText, rendererNames, validateModel } from '@inkstick/core';
import { fontExportName } from '../dist/font-export.js';
import { registeredRelationshipExample } from '../examples/registered-font-diagrams.mjs';

const bytes = await readFile(new URL('../assets/fonts/InkstickMono-Regular.ttf', import.meta.url));
const fonts = { Registry: fontFamily([bytes]) };
const family = fontExportName(fontFace(bytes));
const rule = (target, text, scope = {}) => ({ selector: { target, ...scope }, style: { text } });
const view = (options = {}, edge = {}) => diagram('class', { direction: 'right', ...options })
  .class('Release').class('Receipt').connect('Release', 'Receipt', 'directed-association', { id: 'accept', label: 'Recorded', ...edge }).build();

async function svgRows(model, renderer = 'inkstick') {
  const svg = await renderSvg(model, { renderer });
  const root = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const captions = Object.fromEntries(Array.from(root.getElementsByTagName('text')).map(node => [node.textContent, node]));
  return { svg, captions };
}

test('uses a captured edge font in both drawing styles', async () => {
  for (const renderer of rendererNames) {
    const { captions } = await svgRows(view({ fonts }, { style: { text: { font: 'Registry' } } }), renderer);
    assert.equal(captions.Recorded.getAttribute('font-family'), family);
    assert.notEqual(captions.Release.getAttribute('font-family'), family);
  }
});

test('applies an edge rule in its named family', async () => {
  const model = view({ styleRules: [rule('edge', { font: 'mono' }, { diagram: 'class' }),
    rule('edge', { color: '#14294d' }, { diagram: 'state' })] });
  const { captions } = await svgRows(model);
  assert.equal(captions.Recorded.getAttribute('font-family'), 'Inkstick Mono');
  assert.notEqual(captions.Recorded.getAttribute('fill'), '#14294d');
});

test('inherits the element text while applying the edge role by property', async () => {
  const model = view({ styleRules: [rule('element', { size: 22, color: '#234678' }), rule('edge', { font: 'mono' })] });
  const { captions } = await svgRows(model);
  assert.equal(captions.Recorded.getAttribute('font-family'), 'Inkstick Mono');
  assert.equal(captions.Recorded.getAttribute('font-size'), '22');
  assert.equal(captions.Recorded.getAttribute('fill'), '#234678');
});

test('gives edge ID selectors precedence over kind defaults', async () => {
  const rules = [rule('edge', { font: 'mono' }, { id: 'accept' }),
    rule('edge', { font: 'diagram', size: 24 }, { kind: 'directed-association' })];
  const { captions } = await svgRows(view({ styleRules: rules }));
  assert.equal(captions.Recorded.getAttribute('font-family'), 'Inkstick Mono');
  assert.equal(captions.Recorded.getAttribute('font-size'), '24');
});

test('keeps an inactive edge kind selector from changing SVG bytes', async () => {
  const inactive = view({ styleRules: [rule('edge', { font: 'mono' }, { kind: 'generalization' })] });
  assert.equal(await renderSvg(inactive), await renderSvg(view()));
});

test('applies inline font fields and retains explicit shaft style', async () => {
  const model = view({ styleRules: [rule('edge', { font: 'diagram', size: 21 })] },
    { style: { line: 'dashed', text: { font: 'mono' } } });
  const { captions, svg } = await svgRows(model);
  assert.equal(captions.Recorded.getAttribute('font-family'), 'Inkstick Mono');
  assert.equal(captions.Recorded.getAttribute('font-size'), '21');
  assert.match(svg, /stroke-dasharray=/);
});

test('uses larger measured caption bounds and keeps the canonical direction', async () => {
  const ordinary = await layoutGraph(view());
  const model = view({ fonts }, { style: { text: { font: 'Registry', size: 38 } } });
  const styled = await layoutGraph(model);
  const label = styled.edges[0].labels[0];
  assert.ok(label.width > ordinary.edges[0].labels[0].width);
  assert.ok(label.height > ordinary.edges[0].labels[0].height);
  assert.deepEqual(styled.edges[0].edge, model.edges[0]);
  assert.match(await renderSvg(model), /data-edge="accept" data-kind="directed-association" data-source-marker="none" data-target-marker="open"/);
});

test('retains the name-reading symbol in the measured caption clearance', async () => {
  const style = { text: { font: 'mono', size: 27 } };
  const directed = view({}, { style, labelDirection: 'source' });
  const [withSymbol, ordinary] = await Promise.all([layoutGraph(directed), layoutGraph(view({}, { style }))]);
  assert.equal(withSymbol.edges[0].labels[0].width - ordinary.edges[0].labels[0].width, 20);
  assert.match(await renderSvg(directed), /data-label-direction="source"/);
});

test('positions wrapped, right-aligned rows in the reserved caption box', async () => {
  const model = view({}, { label: 'Hold receipt', style: { text: { font: 'mono', alignment: 'right', wrapWidth: 70 } } });
  const [layout, { captions }] = await Promise.all([layoutGraph(model), svgRows(model)]);
  const label = layout.edges[0].labels[0];
  assert.deepEqual(label.lines, ['Hold', 'receipt']);
  const x = Number(/translate\(([-.\d]+)/.exec(captions.receipt.getAttribute('transform'))[1]);
  assert.ok(Math.abs(x + label.styledRows[1].width - (label.x + label.width - 4)) < 0.00001);
});

test('lets a Creole font span select its face inside a styled caption', async () => {
  const model = view({ fonts, textFormat: 'creole' }, { label: '<font:Registry>Ledger R112</font>', style: { text: { font: 'mono' } } });
  const { captions } = await svgRows(model);
  assert.equal(captions['Ledger R112'].getAttribute('font-family'), family);
});

test('reports unbound canonical edge fonts at their own slots', () => {
  const ordinary = view();
  const model = { ...ordinary, styleRules: [rule('edge', { font: 'Missing' })],
    edges: [{ ...ordinary.edges[0], style: { text: { font: 'Missing' } } }] };
  assert.deepEqual(validateModel(model).diagnostics.map(({ code, path }) => [code, path]), [
    ['font-unregistered', 'styleRules.0.style.text.font'], ['font-unregistered', 'edges.0.style.text.font'],
  ]);
});

test('keeps State region captions measured and drawn with the selected face', async () => {
  const model = JSON.parse(await readFile(new URL('../examples/state-regions.json', import.meta.url), 'utf8'));
  model.styleRules = [rule('edge', { size: 28, font: 'mono' }, { kind: 'transition' })];
  const valid = validateModel(model);
  assert.equal(valid.ok, true);
  const placed = await layoutGraph(valid.diagram);
  const { captions } = await svgRows(model);
  assert.deepEqual(placed.edges[0].labels[0].lines, ['code', 'accepted']);
  assert.equal(captions.code.getAttribute('font-family'), 'Inkstick Mono');
  assert.equal(captions.accepted.getAttribute('font-family'), 'Inkstick Mono');
  assert.ok(placed.edges[0].labels[0].height > 26);
  assert.deepEqual([placed.edges[0].edge.from, placed.edges[0].edge.to], ['closed', 'unlocked']);
});

test('uses the workflow lane caption sizes in lane routing and paint', async () => {
  const model = JSON.parse(await readFile(new URL('../examples/activity-swimlanes.json', import.meta.url), 'utf8'));
  model.styleRules = [rule('edge', { size: 29, font: 'mono' }, { kind: 'control-flow' })];
  const valid = validateModel(model);
  assert.equal(valid.ok, true);
  const placed = await layoutGraph(valid.diagram);
  const { captions } = await svgRows(model);
  assert.equal(captions.Handoff.getAttribute('font-family'), 'Inkstick Mono');
  assert.ok(placed.edges[1].labels[0].height > 26);
});

test('preserves distinct end-role captions when the central caption changes face', async () => {
  const model = view({ fonts }, { sourceRole: 'written receipt', targetMultiplicity: '1', style: { text: { font: 'Registry' } } });
  const { captions } = await svgRows(model);
  assert.equal(captions.Recorded.getAttribute('font-family'), family);
  assert.ok(captions['written receipt']);
  assert.ok(captions['1']);
});

test('keeps visual font snapshots independent of terminal cell layout', async () => {
  const styled = view({ fonts }, { style: { text: { font: 'Registry', size: 29 } } });
  assert.equal((await renderText(styled)).text, (await renderText(view())).text);
});

test('renders the shipped registered relationship example', async () => {
  const { captions, svg } = await svgRows(await registeredRelationshipExample());
  assert.equal(captions['signs receipt'].getAttribute('font-family'), family);
  assert.match(svg, /data-label-direction="target"/);
});
