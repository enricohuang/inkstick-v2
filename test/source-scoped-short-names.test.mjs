import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { compileText, NodeNameIndex, render, rendererNames } from '@inkstick/core';

const source = readFileSync(new URL('../examples/source-scoped-short-names.ink', import.meta.url), 'utf8');

test('repeated aliases get distinct IDs and relationships bind to local declarations', () => {
  const result = compileText(source);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  const names = new NodeNameIndex(result.input.nodes);
  const inbound = names.find(['Receiving', 'Queue'])[0];
  const outbound = names.find(['Dispatch', 'Queue'])[0];
  assert.deepEqual(names.findShort('Queue'), [inbound, outbound]);
  assert.equal(inbound.label, 'Inbound queue');
  assert.equal(outbound.label, 'Outbound queue');
  assert.notEqual(inbound.id, outbound.id);
  assert.deepEqual(result.input.edges.map(({ from, to }) => [from, to]), [
    [names.find(['Receiving', 'Router'])[0].id, inbound.id],
    [names.find(['Dispatch', 'Router'])[0].id, outbound.id],
  ]);
});

test('dotted namespace paths can repeat a package segment across different roots', () => {
  const input = 'namespace Receiving.Items {\nclass Queue\n}\nnamespace Dispatch.Items {\nclass Queue\n}';
  const result = compileText(input);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  const names = new NodeNameIndex(result.input.nodes);
  const left = names.find(['Receiving', 'Items'])[0];
  const right = names.find(['Dispatch', 'Items'])[0];
  assert.notEqual(left.id, right.id);
  assert.equal(names.find(['Receiving', 'Items', 'Queue'])[0].parent, left.id);
  assert.equal(names.find(['Dispatch', 'Items', 'Queue'])[0].parent, right.id);
});

for (const renderer of rendererNames) {
  test(renderer + ' keeps the two displayed queues and both relationship routes', async () => {
    const { svg, layout } = await render(source, { renderer });
    assert.ok(svg.includes('Inbound queue'));
    assert.ok(svg.includes('Outbound queue'));
    assert.equal(layout.edges.length, 2);
    assert.notEqual(layout.edges[0].edge.to, layout.edges[1].edge.to);
  });
}
