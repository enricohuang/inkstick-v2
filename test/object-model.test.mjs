import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, parseModel, render, rendererNames, validateModel } from '@inkstick/core';

const json = JSON.parse(await readFile(new URL('../examples/object.json', import.meta.url), 'utf8'));

test('Object JSON and builder share instance IDs, slot rows and default links', () => {
  const builder = diagram('object')
    .object('cart', 'cart : Cart', { attributes: ['quantity = 2'] })
    .object('item', 'item : Book').connect('cart', 'item');
  assert.deepEqual(builder.build(), parseModel(json));
  assert.equal(builder.build().edges[0].kind, 'link');
});

test('Object graph validation refuses classifier declarations and unsupported relationships', () => {
  const nodes = [{ kind: 'class', id: 'x' }, json.nodes[1]];
  const result = validateModel({ ...json, nodes, edges: [{ from: 'x', to: 'item', kind: 'generalization' }] });
  assert.deepEqual(result.diagnostics.map(({ code, path }) => [code, path]), [
    ['notation', 'nodes.0.kind'], ['notation', 'edges.0.kind'],
  ]);
});

test('Object paint underlines instance names and measures one slot compartment', async () => {
  for (const renderer of rendererNames) {
    const { svg, layout } = await render(json, { renderer });
    const [cart, item] = layout.nodes;
    assert.equal(cart.height, 88);
    assert.equal(cart.compartments.length, 1);
    assert.ok(item.x > cart.x);
    assert.match(svg, /text-decoration="underline">cart : Cart<\/text>/);
    assert.match(svg, /data-member-key="attributes\.0"[^]*?>quantity = 2<\/text>/);
  }
  const mixed = diagram('class').class('Cart').object('cart', 'cart : Cart').associate('Cart', 'cart');
  assert.equal((await render(mixed)).layout.nodes.length, 2);
});
