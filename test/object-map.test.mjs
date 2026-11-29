import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { MapEntrySchema, diagram, exportXmi, nodeNotation, render, rendererNames, renderText, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/object-map.json', import.meta.url), 'utf8'));

test('Map builders retain ordered keys and distinguish omitted and empty values', () => {
  const node = example.nodes[0];
  const built = diagram('object').map(node.id, node.label, node.mapEntries).build().nodes[0];
  assert.equal(built.kind, 'object');
  assert.equal(nodeNotation(built), 'object-map');
  assert.deepEqual(built.mapEntries, node.mapEntries.map(entry => MapEntrySchema.parse(entry)));
  assert.deepEqual(exportXmi(example).model.nodes[0].mapEntries, node.mapEntries);
  const invalid = validateModel({ ...example, nodes: [
    { ...node, mapEntries: [{ key: 'queue' }, { key: 'queue', value: '' }] },
  ] });
  assert.deepEqual(invalid.diagnostics.map(({ code, path }) => [code, path]), [['map-key', 'nodes.0.mapEntries.1.key']]);
});

for (const renderer of rendererNames) {
  test(`${renderer} measures a spanning Map row and each keyed value cell`, async () => {
    const { svg, layout } = await render(example, { renderer, metadata: false });
    const node = layout.nodes[0];
    assert.equal(node.header.some(row => row.underline), false);
    assert.deepEqual(node.mapTable.rows.map(row => [row.key, row.valueLines?.length]), [
      ['Scheduled departures', undefined], ['Dock 4', 1], ['Dock 7', 1], ['Night counter', 2],
    ]);
    assert.ok(node.mapTable.rows[3].height > node.mapTable.rows[2].height);
    const dom = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const rows = [...dom.getElementsByTagName('g')].filter(group => group.hasAttribute('data-map-row'));
    assert.deepEqual(rows.map(row => row.getAttribute('data-map-key')), example.nodes[0].mapEntries.map(row => row.key));
    assert.match(rows[1].textContent, /Ready by noon/);
  });
}

test('terminal Map rendering retains keyed values and spanning captions', async () => {
  const result = await renderText(example);
  for (const token of ['Scheduled departures', 'Dock 4', 'Ready by noon', 'After 18:00'])
    assert.ok(result.text.includes(token), token);
});
