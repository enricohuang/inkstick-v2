import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, fontFace, fontFamily, layoutGraph, renderSvg, renderText, rendererNames, validateModel } from '@inkstick/core';
import { fontExportName } from '../dist/font-export.js';

const bytes = await readFile(new URL('../assets/fonts/InkstickMono-Regular.ttf', import.meta.url));
const captured = fontExportName(fontFace(bytes));
const fonts = { Dispatch: fontFamily([bytes]) };
const portableMono = 'Inkstick Mono';
const rule = (target, text, qualifiers = {}) => ({ selector: { target, ...qualifiers }, style: { text } });
const view = (styleRules = [], node = {}, options = {}) => diagram('class', { ...(styleRules.length && { styleRules }), ...options })
  .class('Card', 'Dispatch card', { stereotypes: [{ name: 'approved', label: 'Certificated' }],
    attributes: [{ name: 'batch', type: 'String' }], operations: [{ name: 'seal' }], ...node })
  .class('Registry').connect('Card', 'Registry', 'generalization').build();

async function drawing(model, renderer = 'inkstick') {
  const svg = await renderSvg(model, { renderer });
  const xml = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const rows = [...xml.getElementsByTagName('text')];
  return { svg, xml, rows, row: value => {
    const text = rows.find(row => row.textContent === value);
    assert.ok(text, `Expected a visible caption ${value}`);
    return text;
  } };
}

test('uses one captured family for each inherited classifier role in both drawing styles', async () => {
  const model = view([rule('element', { font: 'Dispatch' })], {}, { fonts });
  for (const renderer of rendererNames) {
    const { row } = await drawing(model, renderer);
    for (const name of ['Dispatch card', '«Certificated»', 'batch: String', 'seal()', 'Registry']) {
      assert.equal(row(name).getAttribute('font-family'), captured);
    }
  }
});

test('merges separate name, stereotype and member rules by property', async () => {
  const { row } = await drawing(view([
    rule('node', { color: '#234563', size: 22 }), rule('node-header', { font: 'mono', size: 30 }),
    rule('node-stereotype', { font: 'Dispatch' }), rule('node-member', { color: '#643322' }),
  ], {}, { fonts }));
  assert.equal(row('Dispatch card').getAttribute('font-family'), portableMono);
  assert.equal(row('Dispatch card').getAttribute('font-size'), '30');
  assert.equal(row('«Certificated»').getAttribute('font-family'), captured);
  assert.equal(row('«Certificated»').getAttribute('fill'), '#234563');
  assert.equal(row('batch: String').getAttribute('font-size'), '22');
  assert.equal(row('batch: String').getAttribute('fill'), '#643322');
});

test('lets the identity selector outrank stereotype and kind selectors', async () => {
  const { row } = await drawing(view([rule('node-header', { size: 22 }, { id: 'Card' }),
    rule('node-header', { size: 24 }, { stereotype: 'approved' }), rule('node-header', { size: 26 }, { kind: 'class' })]));
  assert.equal(row('Dispatch card').getAttribute('font-size'), '22');
  assert.equal(row('Registry').getAttribute('font-size'), '26');
});

test('matches stereotype names independently of their printed labels', async () => {
  const { row } = await drawing(view([rule('node-header', { size: 24 }, { stereotype: 'approved' }),
    rule('node-header', { size: 32 }, { stereotype: 'Certificated' })]));
  assert.equal(row('Dispatch card').getAttribute('font-size'), '24');
});

test('resolves equal selector weights and explicit source-order selectors by declaration order', async () => {
  const { row } = await drawing(view([rule('node-header', { size: 19 }, { kind: 'class', cascade: 'source-order' }),
    rule('node-header', { size: 25 }, { cascade: 'source-order' }), rule('node-header', { size: 27 }, { cascade: 'source-order' })]));
  assert.equal(row('Dispatch card').getAttribute('font-size'), '27');
});

test('gives a specificity-ranked kind selector precedence over an ordinary rule', async () => {
  const { row } = await drawing(view([rule('node-header', { size: 23 }, { kind: 'class' }), rule('node-header', { size: 25 })]));
  assert.equal(row('Dispatch card').getAttribute('font-size'), '23');
});

test('leaves the same seeded SVG for irrelevant diagram and kind scopes', async () => {
  const plain = view();
  const scoped = view([rule('element', { font: 'mono' }, { diagram: 'package' }),
    rule('node-header', { font: 'mono' }, { kind: 'interface' })]);
  assert.equal(await renderSvg(plain), await renderSvg(scoped));
});

test('applies node inline text after part rules and explicit part text last', async () => {
  const model = view([rule('node-header', { font: 'mono', size: 24 }), rule('node-member', { size: 24 })], {
    style: { text: { size: 22, color: '#472738' } }, headerTextStyle: { size: 29 },
    memberTextStyle: { font: 'Dispatch' }, stereotypeTextStyle: { font: 'mono', size: 20 },
  }, { fonts });
  const { row } = await drawing(model);
  assert.equal(row('Dispatch card').getAttribute('font-size'), '29');
  assert.equal(row('Dispatch card').getAttribute('font-family'), portableMono);
  assert.equal(row('batch: String').getAttribute('font-size'), '22');
  assert.equal(row('batch: String').getAttribute('font-family'), captured);
  assert.equal(row('«Certificated»').getAttribute('font-size'), '20');
  assert.equal(row('«Certificated»').getAttribute('fill'), '#472738');
});

test('clears inherited numeric weight when a local bold shortcut selects regular', async () => {
  const model = view([rule('element', { weight: 800 })], { headerTextStyle: { bold: false } });
  const { row } = await drawing(model);
  assert.equal(row('Dispatch card').hasAttribute('stroke-width'), false);
  assert.ok(Number(row('batch: String').getAttribute('stroke-width')) > 0);
});

test('reserves measured width and height for a larger registered heading and preserves endpoints', async () => {
  const ordinary = view();
  const styled = view([rule('node-header', { font: 'Dispatch', size: 42 })], {}, { fonts });
  const [before, after] = await Promise.all([layoutGraph(ordinary), layoutGraph(styled)]);
  const card = layout => layout.nodes.find(({ node }) => node.id === 'Card');
  assert.ok(card(after).width > card(before).width);
  assert.ok(card(after).headerHeight > card(before).headerHeight);
  assert.deepEqual(after.edges.map(({ edge }) => edge), before.edges.map(({ edge }) => edge));
  const { svg } = await drawing(styled);
  assert.match(svg, /data-kind="generalization" data-source-marker="none" data-target-marker="triangle"/);
});

test('preserves abstract italic lettering even with an upright visual preference', async () => {
  const model = view([], { abstract: true, headerTextStyle: { font: 'mono', italic: false },
    operations: [{ name: 'seal', abstract: true }], memberTextStyle: { font: 'mono', italic: false } });
  const { row } = await drawing(model);
  assert.match(row('Dispatch card').getAttribute('transform'), /skewX/);
  assert.match(row('seal()').getAttribute('transform'), /skewX/);
});

test('keeps static member underlines within the styled compartment', async () => {
  const model = view([], { attributes: [{ name: 'batch', type: 'String', static: true }], memberTextStyle: { font: 'mono', size: 30 } });
  const { row } = await drawing(model);
  const label = row('batch: String');
  assert.equal(label.nextSibling.tagName, 'path');
  assert.match(label.nextSibling.getAttribute('d'), / h /);
  const layout = await layoutGraph(model);
  const card = layout.nodes.find(placed => placed.node.id === 'Card');
  assert.ok(card.compartments[0][0].height >= 43);
});

test('honors inline Creole font overrides inside a styled role', async () => {
  const model = view([rule('node-member', { font: 'mono' })], { attributes: ['<font:Dispatch>Batch encoded</font>'] }, { fonts, textFormat: 'creole' });
  const { row } = await drawing(model);
  assert.equal(row('Batch encoded').getAttribute('font-family'), captured);
});

test('paints measured tables with classifier compartment typography', async () => {
  const model = view([rule('node-member', { font: 'mono' })], { attributes: ['| Label | Value |\n| batch | R107 |'] }, { textFormat: 'creole' });
  const { row, svg } = await drawing(model);
  assert.match(svg, /data-rich-block="table"/);
  assert.equal(row('R107').getAttribute('font-family'), portableMono);
});

test('resolves conditional ink against the classifier surface or requested page', async () => {
  const color = { kind: 'conditional-color', light: '#131313', dark: '#eeeeee' };
  const model = view([rule('node', { color })], { style: { background: '#131313' }, memberTextStyle: { contrastBackground: 'page' } }, { pageStyle: { background: '#eeeeee' } });
  const { row } = await drawing(model);
  assert.equal(row('Dispatch card').getAttribute('fill'), '#eeeeee');
  assert.equal(row('batch: String').getAttribute('fill'), '#131313');
});

test('places wrapped headings and member rows within the measured classifier content box', async () => {
  const model = view([], { headerTextStyle: { font: 'mono', wrapWidth: 90, alignment: 'right' },
    memberTextStyle: { font: 'mono', alignment: 'center' } });
  const { row } = await drawing(model);
  const layout = await layoutGraph(model);
  const card = layout.nodes.find(placed => placed.node.id === 'Card');
  assert.deepEqual(card.header.map(({ text }) => text), ['«Certificated»', 'Dispatch', 'card']);
  const x = element => Number(/translate\(([-.\d]+)/.exec(element.getAttribute('transform'))[1]);
  const start = card.x + card.width - 20 - card.header[1].width;
  assert.ok(Math.abs(x(row('Dispatch')) - start) < 0.0001);
});

test('reports every missing canonical family at the concrete text slot', () => {
  const invalid = { ...view(), styleRules: [rule('node', { font: 'Missing' })] };
  invalid.nodes[0] = { ...invalid.nodes[0], style: { text: { font: 'Missing' } }, headerTextStyle: { font: 'Missing' },
    memberTextStyle: { font: 'Missing' }, stereotypeTextStyle: { font: 'Missing' } };
  assert.deepEqual(validateModel(invalid).diagnostics.map(({ code, path }) => [code, path]), [
    ['font-unregistered', 'styleRules.0.style.text.font'], ['font-unregistered', 'nodes.0.style.text.font'],
    ['font-unregistered', 'nodes.0.headerTextStyle.font'], ['font-unregistered', 'nodes.0.memberTextStyle.font'],
    ['font-unregistered', 'nodes.0.stereotypeTextStyle.font'],
  ]);
  assert.equal(validateModel({ ...invalid, fontAliases: { Missing: 'mono' } }).ok, true);
});

test('keeps visual typography independent of the terminal cell layout and paint-only rules', async () => {
  const visual = view([rule('node-header', { font: 'mono', size: 32 })]);
  assert.equal((await renderText(visual, { format: 'utxt' })).text, (await renderText(view(), { format: 'utxt' })).text);
  const model = { ...view(), styleRules: [{ selector: { target: 'node-member' }, style: { background: '#ffffff' } }] };
  assert.equal(validateModel(model).ok, false);
});
