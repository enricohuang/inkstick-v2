import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { render, rendererNames, StyleSchema, textCapabilities } from '@inkstick/core';

const fixture = JSON.parse(await readFile(new URL('../examples/component-style-rules.json', import.meta.url), 'utf8'));

test('reusable styles pick measured component notation before an inline override', async () => {
  assert.deepEqual(StyleSchema.parse({ componentStyle: 'uml1' }), { componentStyle: 'uml1' });
  assert.deepEqual(textCapabilities.componentStyles.values, ['uml1', 'uml2', 'rectangle']);
  for (const renderer of rendererNames) {
    const { layout, svg } = await render(fixture, { renderer });
    const nodes = new Map(layout.nodes.map(row => [row.node.id, row]));
    const xml = new DOMParser().parseFromString(svg, 'image/svg+xml');
    for (const [id, style] of [['Loader', 'uml1'], ['Archive', 'rectangle'], ['Verifier', 'uml2']]) {
      assert.equal(nodes.get(id).node.style.componentStyle, style);
      const rendered = Array.from(xml.getElementsByTagName('g')).find(group => group.getAttribute('data-node') === id);
      assert.ok(Array.from(rendered.getElementsByTagName('g')).some(group => group.getAttribute('data-component-style') === style));
    }
    assert.deepEqual(layout.edges.map(row => [row.edge.from, row.edge.to, row.edge.kind]), [
      ['Loader', 'Verifier', 'dependency'], ['Verifier', 'Archive', 'dependency'],
    ]);
    assert.equal(nodes.get('Loader').node.ports[0].id, 'receive');
  }
});

test('an element default only projects a component silhouette on Component views', async () => {
  const model = { type: 'component', nodes: [{ id: 'Core', kind: 'component' }, { id: 'Demand', kind: 'interface' }],
    styleRules: [{ selector: { target: 'element' }, style: { componentStyle: 'rectangle' } }] };
  const { layout, svg } = await render(model);
  assert.equal(layout.nodes.find(row => row.node.id === 'Core').node.style.componentStyle, 'rectangle');
  assert.equal(layout.nodes.find(row => row.node.id === 'Demand').node.style?.componentStyle, undefined);
  assert.equal((svg.match(/data-component-style=/g) ?? []).length, 1);
});
