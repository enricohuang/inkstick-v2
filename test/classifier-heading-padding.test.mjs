import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, render, rendererNames, validate } from '@inkstick/core';

const sample = JSON.parse(await readFile(new URL('../examples/classifier-heading-padding.json', import.meta.url), 'utf8'));

for (const renderer of rendererNames) test(renderer + ' separates padding for the name from the stereotype and member measurements', async () => {
  const { layout } = await render(sample, { renderer });
  const [arrival, receipt] = layout.nodes;
  assert.deepEqual(arrival.headerSpacing, {
    padding: { top: 16, right: 18, bottom: 24, left: 51 }, stereotypeRows: 1,
  });
  assert.equal(receipt.headerSpacing.padding.top, 32);
  const standard = structuredClone(sample);
  delete standard.nodes[0].headerPadding;
  const before = (await render(standard, { renderer })).layout.nodes[0];
  assert.equal(arrival.headerHeight, before.headerHeight);
  assert.deepEqual(arrival.compartments, before.compartments);
  assert.deepEqual(arrival.header.map(row => row.text), before.header.map(row => row.text));
});

test('zero and role-scoped padding override the main box rule', async () => {
  const styleRules = [
    { selector: { target: 'node-header', id: 'First' }, style: { padding: 6 } },
    { selector: { target: 'element', id: 'First' }, style: { padding: 51 } },
    { selector: { target: 'node', id: 'Second' }, style: { padding: 29 } },
  ];
  const input = diagram('class').class('First', 'First').class('Second', 'Second')
    .class('Third', 'Third', { headerPadding: 0, style: { padding: 29 } }).build();
  const { layout } = await render({ ...input, styleRules });
  assert.deepEqual(layout.nodes.map(node => node.headerSpacing.padding.top), [6, 29, 0]);
  assert.equal(validate({ ...input, nodes: [{ id: 'A', kind: 'class', headerPadding: -1 }] }).ok, false);
});
