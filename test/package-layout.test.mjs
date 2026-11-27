import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, render, rendererNames, validateModel } from '@inkstick/core';

const input = JSON.parse(await readFile(new URL('../examples/package-diagram.json', import.meta.url), 'utf8'));

test('builder scopes restore the previous parent and select Package default dependencies', () => {
  const builder = diagram('package').package('Library').within('Library', scope => {
    scope.package('Shelf').within('Shelf', nested => nested.class('Book'));
    scope.class('Reader');
  }).class('Catalog').connect('Catalog', 'Book');
  const model = builder.build();
  assert.deepEqual(model.nodes.map(({ id, parent }) => [id, parent]), [
    ['Library', undefined], ['Shelf', 'Library'], ['Book', 'Shelf'],
    ['Reader', 'Library'], ['Catalog', undefined],
  ]);
  assert.equal(model.edges[0].kind, 'dependency');
});

test('unknown and cyclic package parent IDs carry located model diagnostics', () => {
  const unknown = validateModel({ ...input, nodes: [{ id: 'Book', kind: 'class', parent: 'missing' }], edges: [] });
  assert.deepEqual(unknown.diagnostics.map(({ code, path }) => [code, path]), [['unknown-parent', 'nodes.0.parent']]);
  const cyclic = validateModel({ ...input, nodes: [{ id: 'Shelf', kind: 'package', parent: 'Shelf' }], edges: [] });
  assert.deepEqual(cyclic.diagnostics.map(({ code, path }) => [code, path]), [['containment-cycle', 'nodes.0.parent']]);
});

test('nested Package frames enclose their children below the measured headings', async () => {
  for (const renderer of rendererNames) {
    const { svg, layout } = await render(input, { renderer });
    const [outer, inner, book] = layout.nodes;
    assert.ok(inner.x >= outer.x && inner.y >= outer.y + outer.headerHeight);
    assert.ok(inner.x + inner.width <= outer.x + outer.width);
    assert.ok(book.x >= inner.x && book.y >= inner.y + inner.headerHeight);
    assert.ok(book.y + book.height <= inner.y + inner.height);
    assert.match(svg, /data-node="Library" data-kind="package"/);
    assert.ok(svg.indexOf('data-node="Shelf"') < svg.indexOf('data-node="Book"'));
  }
});

test('compound layout offsets keep local and cross-scope routes on their actual endpoints', async () => {
  const { layout } = await render(input);
  const byId = new Map(layout.nodes.map(node => [node.node.id, node]));
  const touches = (point, node) => {
    const x = point.x - node.x;
    const y = point.y - node.y;
    return (x === 0 || x === node.width) && y >= 0 && y <= node.height
      || (y === 0 || y === node.height) && x >= 0 && x <= node.width;
  };
  for (const { edge, points } of layout.edges) {
    assert.ok(touches(points[0], byId.get(edge.from)), edge.from);
    assert.ok(touches(points.at(-1), byId.get(edge.to)), edge.to);
  }
});
