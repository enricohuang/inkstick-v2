import assert from 'node:assert/strict';
import { test } from 'node:test';
import { diagram, getRenderingBackend, parseModel, render, rendererNames } from '@inkstick/core';

const account = () => diagram('class').class('Account', 'Account', {
  attributes: [{ name: 'balance', type: 'Decimal', visibility: 'private' }],
  operations: [{ name: 'credit', parameters: ['amount: Decimal'], type: 'void', visibility: 'public' }],
}).build();

test('structured Class members survive builder and canonical JSON round trips', () => {
  const model = account();
  assert.deepEqual(model.nodes[0].attributes, [{ name: 'balance', type: 'Decimal', visibility: 'private' }]);
  assert.deepEqual(parseModel(JSON.parse(JSON.stringify(model))), model);
});

test('each renderer measures compartments with its own bundled font', async () => {
  for (const renderer of rendererNames) {
    const backend = getRenderingBackend(renderer);
    const result = await render(account(), { renderer });
    const node = result.layout.nodes[0];
    const [attribute, operation] = node.compartments.map(rows => rows[0]);
    assert.deepEqual([attribute.text, operation.text], ['balance: Decimal', 'credit(amount: Decimal): void']);
    assert.equal(node.width, Math.max(192, ...[attribute, operation].map(row => backend.text.measure(row.text) + row.leadingWidth + 40)));
    assert.equal(node.headerHeight, 48);
    assert.equal(node.height, 128);
    assert.match(result.svg, /data-visibility-icon="private"/);
    assert.match(result.svg, /data-visibility-icon="public"/);
  }
});

test('zero-size visibility icons use textual markers', async () => {
  const result = await render({ ...account(), visibilityIcons: { size: 0 } });
  assert.deepEqual(result.layout.nodes[0].compartments.map(rows => rows[0].text), [
    '− balance: Decimal', '+ credit(amount: Decimal): void',
  ]);
  assert.doesNotMatch(result.svg, /data-visibility-icon=/);
});

test('literal rows and structured styles paint in their measured compartments', async () => {
  const model = diagram('class').class('Library', 'Library', {
    abstract: true,
    operations: [{ name: 'open', static: true, abstract: true }],
    body: ['literal <entry>'],
    constraints: ['name differs from ID'],
  });
  const { svg, layout } = await render(model);
  assert.equal(layout.nodes[0].compartments.length, 4);
  assert.match(svg, /font-style="italic" text-decoration="underline">open\(\)/);
  assert.match(svg, /literal &lt;entry&gt;/);
  assert.match(svg, /\{name differs from ID\}/);
});
