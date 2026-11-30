import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, extractDiagramMetadata, render, validate } from '@inkstick/core';

const fixture = JSON.parse(await readFile(new URL('../examples/canonical-layout-groups.json', import.meta.url)));

test('measured groups keep nested members close and preserve the attached Comment', async () => {
  for (const engine of ['elk', 'graphviz']) for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout, svg } = await render({ ...fixture, layoutOptions: { engine } }, { renderer, metadata: true });
    const boxes = new Map(layout.nodes.map(node => [node.node.id, node]));
    assert.equal(boxes.size, fixture.nodes.length);
    assert.ok(boxes.get('Freshness').y + boxes.get('Freshness').height < boxes.get('Cache').y);
    assert.ok(boxes.get('Store').x - boxes.get('Cache').x < boxes.get('Cache').x - boxes.get('Dispatcher').x);
    const model = extractDiagramMetadata(svg).model;
    assert.deepEqual(model.layoutGroups, fixture.layoutGroups);
    assert.deepEqual(model.edges.map(({ from, to }) => [from, to]), fixture.edges.map(({ from, to }) => [from, to]));
    assert.ok(![...boxes.values()].some(node => node.node.parent));
    assert.ok(!svg.includes('data-node="layout-group:'));
  }
});

test('group requests leave qualified Package owners and member IDs unchanged', async () => {
  const model = diagram('class', { namespaceLayout: 'compact' })
    .node('package', 'Staging', 'Staging', { container: true })
    .node('package', 'Catalog', 'Catalog', { container: true })
    .class('Review', 'Review', { parent: 'Staging', qualifiedName: ['Staging', 'Review'] })
    .class('Record', 'Record', { parent: 'Catalog', qualifiedName: ['Catalog', 'Record'] })
    .connect('Review', 'Record', 'directed-association')
    .together(['Review', 'Record']).build();
  const { layout } = await render(model);
  const placed = new Map(layout.nodes.map(node => [node.node.id, node]));
  assert.equal(placed.get('Review').node.parent, 'Staging');
  assert.equal(placed.get('Record').node.parent, 'Catalog');
  assert.deepEqual(placed.get('Record').node.qualifiedName, ['Catalog', 'Record']);
  assert.equal(placed.get('Record').depth, placed.get('Catalog').depth + 1);
  assert.ok(layout.edges[0].points.every(({ x, y }) => Number.isFinite(x) && Number.isFinite(y)));
});

test('layout validation locates unknown, repeated and later overlapping requests', () => {
  const invalid = validate({ ...fixture, layoutGroups: [{ members: ['Cache', 'Missing', 'Cache'] }] });
  assert.equal(invalid.ok, false);
  assert.deepEqual(invalid.diagnostics.map(({ code, path }) => [code, path]), [
    ['layout-group-reference', 'layoutGroups.0.members.1'], ['layout-group-duplicate', 'layoutGroups.0.members.2'],
  ]);
  const overlap = validate({ ...fixture, layoutGroups: [{ members: ['Cache', 'Store'] }, { members: ['Store', 'Archive'] }] });
  assert.equal(overlap.ok, true);
  assert.ok(overlap.diagnostics.some(({ code, severity }) => code === 'layout-group-overlap' && severity === 'warning'));
  const empty = validate({ type: 'class', nodes: [], layoutGroups: [{ members: [] }] });
  assert.equal(empty.ok, true);
});
