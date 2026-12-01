import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, render, rendererNames } from '@inkstick/core';

const fixture = await readFile(new URL('../examples/classifier-inline-paint.ink', import.meta.url), 'utf8');

test('independent inline paint properties retain their exact source addresses', () => {
  const result = compileText(fixture);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.deepEqual(result.diagnostics, []);
  const [receipt, order] = result.input.nodes;
  assert.deepEqual(receipt.headerFillStyle, {
    background: { kind: 'linear-gradient', from: '#add8e6', to: '#e0ffff', direction: 'horizontal' },
  });
  assert.deepEqual(receipt.style, { background: '#f5deb3', color: '#4682b4', line: 'bold', text: { color: '#00008b' } });
  assert.deepEqual(order.style, { background: 'wheat', line: 'dashed', color: '#4682b4' });
  const line = fixture.split('\n')[1];
  assert.equal(result.sourceMap['nodes.0.headerFillStyle.background'].column, line.indexOf('LightBlue') + 1);
});

test('reopening replaces paint while preserving the member and relationship', () => {
  const source = `class Receipt #red;header:lime {
  + manifest: String
}
class Order
Order --> Receipt
class Receipt
`;
  const result = compileText(source);
  assert.ok(result.ok);
  const receipt = result.input.nodes[0];
  assert.equal(receipt.style, undefined);
  assert.equal(receipt.headerFillStyle, undefined);
  assert.equal(receipt.attributes[0].name, 'manifest');
  assert.equal(result.input.edges[0].to, 'Receipt');
  assert.equal(result.sourceMap['nodes.0.headerFillStyle.background'], undefined);
});

for (const renderer of rendererNames) test(renderer + ' draws the styled header, divider and border in the shared geometry', async () => {
  const {svg,layout} = await render(fixture, {renderer});
  assert.match(svg, /data-header-fill="Receipt"/);
  assert.match(svg, /stop-color="#add8e6"/);
  assert.match(svg, /stroke="#4682b4"/);
  assert.match(svg, /stroke-dasharray="/);
  assert.equal(layout.edges[0].edge.from, 'Order');
});
