import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, fontFace, fontFamily, parseModel, render, rendererNames, validateModel } from '@inkstick/core';
import { fontExportName } from '../dist/font-export.js';
import { registeredPortExample } from '../examples/registered-font-diagrams.mjs';

const bytes = await readFile(new URL('../assets/fonts/InkstickMono-Regular.ttf', import.meta.url));
const captured = fontExportName(fontFace(bytes));
const fonts = { Editorial: fontFamily([bytes]) };
const portRule = (text, selector = {}) => ({ selector: { target: 'port', ...selector }, style: { text } });
const channels = (ports, options = {}) => diagram('component', { fonts, ...options })
  .component('Gate', 'Dispatch gate', { ports }).build();
const fragments = svg => Array.from(new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName('g'))
  .filter(group => group.hasAttribute('data-port'));
const labels = group => Array.from(group.getElementsByTagName('text'));
const row = (groups, id) => labels(groups.find(group => group.getAttribute('data-port') === id))[0];
const family = element => element.getAttribute('font-family');

for (const renderer of rendererNames) {
  test(`uses an omitted port ID as a view-only caption in ${renderer}`, async () => {
    const model = channels([{ id: 'input' }]);
    const { svg, layout } = await render(model, { renderer });
    assert.equal(row(fragments(svg), 'input').textContent, 'input');
    assert.equal(model.nodes[0].ports[0].label, undefined);
    assert.equal(layout.nodes[0].ports[0].label, 'input');
  });

  test(`uses a captured port face and leaves the owner face independent in ${renderer}`, async () => {
    const model = channels([{ id: 'input', label: '<font:Editorial>dispatch check</font>', style: { text: { size: 23 } } }],
      { textFormat: 'creole' });
    const { svg, layout } = await render(model, { renderer });
    const caption = row(fragments(svg), 'input');
    assert.equal(family(caption), captured);
    assert.equal(caption.getAttribute('font-size'), '23');
    const text = Array.from(new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName('text'));
    assert.notEqual(family(text.find(line => line.textContent === 'Dispatch gate')), captured);
    assert.match(layout.nodes[0].ports[0].caption.lines[0], /Editorial/);
  });

  test(`keeps all four port centers and route endpoints on their authored boundaries in ${renderer}`, async () => {
    const sides = ['west', 'east', 'north', 'south'];
    const view = diagram('component', { direction: 'right', styleRules: [portRule({ font: 'mono', size: 31 })] });
    view.component('Hub', 'Hub', { ports: sides.map(side => ({ id: side, side })) });
    for (const side of sides) view.component(`Link_${side}`).connect(`Hub.${side}`, `Link_${side}`, 'connector');
    const { layout } = await render(view.build(), { renderer });
    const hub = layout.nodes.find(item => item.node.id === 'Hub');
    for (const port of hub.ports) {
      const horizontal = port.side === 'north' || port.side === 'south';
      const start = horizontal ? hub.y : hub.x;
      const length = horizontal ? hub.height : hub.width;
      const positive = port.side === 'south' || port.side === 'east';
      assert.equal(horizontal ? port.y + 5 : port.x + 5, start + (positive ? length : 0));
      const route = layout.edges.find(edge => edge.edge.from === `Hub.${port.id}`);
      const origin = route.points[0];
      assert.ok(origin.x >= port.x && origin.x <= port.x + 10);
      assert.ok(origin.y >= port.y && origin.y <= port.y + 10);
    }
  });

  test(`reserves a measured wide and multiline compound port caption in ${renderer}`, async () => {
    const view = await registeredPortExample();
    const styled = view.nodes[2].ports[0];
    styled.label = 'incoming parcel\nscan consent';
    styled.style = { text: { size: 28, wrapWidth: 117 } };
    const { layout } = await render(view, { renderer });
    const port = layout.nodes.find(node => node.node.id === 'Reader').ports[0];
    const box = port.caption;
    assert.deepEqual(box.lines, ['incoming parcel', 'scan consent']);
    assert.ok(box.rows.some(row => row.width > 117));
    assert.equal(box.width, Math.max(...box.rows.map(row => row.width)));
    assert.equal(box.height, box.rows.reduce((total, row) => total + row.height, 0));
    assert.ok(box.x >= 0 && box.y >= 0 && box.x + box.width <= layout.width && box.y + box.height <= layout.height);
  });
}

test('retains explicit empty labels with neither an SVG caption nor layout reserve', async () => {
  const view = channels([{ id: 'hidden', label: '', style: { text: { font: 'Editorial', size: 29 } } }]);
  const { svg, layout } = await render(view);
  assert.equal(labels(fragments(svg)[0]).length, 0);
  assert.equal(layout.nodes[0].ports[0].caption, undefined);
  assert.equal(view.nodes[0].ports[0].label, '');
});

test('applies element and port defaults before the port ID and inline properties', async () => {
  const rules = [
    { ...portRule({ color: '#135c7d', size: 26 }), selector: { target: 'element' } },
    portRule({ color: '#a71249' }, { kind: 'port' }),
    portRule({ size: 24 }, { id: 'load' }),
  ];
  const { svg } = await render(channels([{ id: 'load', style: { text: { size: 20 } } }, { id: 'send' }], { styleRules: rules }));
  const groups = fragments(svg);
  assert.equal(row(groups, 'load').getAttribute('fill'), '#a71249');
  assert.equal(row(groups, 'load').getAttribute('font-size'), '20');
  assert.equal(row(groups, 'send').getAttribute('fill'), '#a71249');
  assert.equal(row(groups, 'send').getAttribute('font-size'), '26');
});

test('port ID selection is local to each owner and respects the diagram scope', async () => {
  const view = diagram('component', { fonts, styleRules: [
    portRule({ color: '#155485' }, { id: 'bridge' }), portRule({ color: '#a71249' }, { diagram: 'class', id: 'bridge' }),
  ] }).component('Receiver', 'Receiver', { ports: [{ id: 'bridge' }] })
    .component('Sender', 'Sender', { ports: [{ id: 'bridge' }, { id: 'pause' }] }).build();
  const groups = fragments((await render(view)).svg).filter(group => group.getAttribute('data-port') === 'bridge');
  assert.equal(groups.length, 2);
  assert.ok(groups.every(group => labels(group)[0].getAttribute('fill') === '#155485'));
});

test('authoring preserves optional port caption and style fields through canonical JSON', () => {
  const model = channels([{ id: 'audit', style: { text: { font: 'Editorial', wrapWidth: 90 } } }]);
  assert.deepEqual(parseModel(JSON.parse(JSON.stringify(model))), model);
});

test('reports an unregistered port face at the canonical font field', () => {
  const model = channels([{ id: 'audit', style: { text: { font: 'Editorial' } } }]);
  delete model.fonts;
  const result = validateModel(model);
  assert.deepEqual(result.diagnostics.map(({ code, path }) => [code, path]), [['font-unregistered', 'nodes.0.ports.0.style.text.font']]);
});

test('accepts a portable port font alias before selecting the face', async () => {
  const view = channels([{ id: 'audit', label: '<font:Dispatch Caption>review queue</font>' }],
    { textFormat: 'creole', fontAliases: { 'Dispatch Caption': 'Editorial' } });
  const { svg } = await render(view);
  assert.equal(family(row(fragments(svg), 'audit')), captured);
});

test('passes a conditional caption paint through the real page background', async () => {
  const style = { color: { kind: 'conditional-color', light: '#2d427a', dark: '#baf000' }, contrastBackground: 'page' };
  for (const [background, ink] of [['#000000', '#baf000'], ['#ffffff', '#2d427a']]) {
    const view = channels([{ id: 'audit', style: { text: style } }], { pageStyle: { background } });
    const rowText = row(fragments((await render(view)).svg), 'audit');
    assert.equal(rowText.getAttribute('fill'), ink);
  }
});

test('runs the packaged compound port example with both connectors and fonts', async () => {
  const view = await registeredPortExample();
  const { svg, layout } = await render(view);
  const groups = fragments(svg);
  assert.deepEqual(layout.edges.map(({ edge }) => edge.kind), ['connector', 'delegation']);
  assert.equal(family(row(groups, 'scan')), captured);
  for (const id of ['intake', 'inbound']) assert.equal(row(groups, id).getAttribute('font-size'), '16');
});
