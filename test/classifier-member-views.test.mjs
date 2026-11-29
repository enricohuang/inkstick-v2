import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { GraphBuilder, exportXmi, render, rendererNames, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/classifier-member-views.json', import.meta.url), 'utf8'));

test('view rules use the same canonical record through the builder and JSON', () => {
  const rule = { action: 'hide', area: 'spot', selector: { kind: 'classifier-notation', value: 'record' } };
  const model = new GraphBuilder('class').classifier('record', 'Manifest').view(rule).build();
  assert.deepEqual(model.viewRules, [rule]);
  const { nodes, viewRules } = exportXmi(example).model;
  assert.deepEqual(nodes[0].attributes, example.nodes[0].attributes);
  assert.deepEqual(nodes[0].operations, example.nodes[0].operations);
  assert.deepEqual(viewRules, example.viewRules);
  const checked = validateModel({ ...example, viewRules: [
    { action: 'hide', area: 'spot', selector: { kind: 'id', value: 'Unknown' }, empty: true },
  ] });
  assert.equal(checked.ok, false);
  assert.deepEqual(checked.diagnostics.map(({ code, path }) => [code, path]), [
    ['view-reference', 'viewRules.0.selector.value'], ['view-rule', 'viewRules.0'],
  ]);
});

for (const renderer of rendererNames) {
  test(`${renderer} measures only visible Class rows while keeping source member keys`, async () => {
    const { svg, layout } = await render(example, { renderer, metadata: false });
    const manifest = layout.nodes.find(({ node }) => node.id === 'Manifest');
    const scanner = layout.nodes.find(({ node }) => node.id === 'Scanner');
    assert.deepEqual(manifest.compartments.map(rows => rows.map(row => row.key)), [['attributes.1'], ['operations.0']]);
    assert.deepEqual(scanner.compartments.map(rows => rows.map(row => row.key)), [['operations.0']]);
    assert.match(svg, /dispatch/);
    assert.match(svg, /departure/);
    assert.match(svg, /release\(\)/);
    assert.doesNotMatch(svg, /warehouseCode|data-classifier-spot="Manifest"/);
    assert.match(svg, /data-classifier-spot="Scanner" data-spot-label="I"/);
  });
}
