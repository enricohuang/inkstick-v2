import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { diagram, parseModel, render, rendererNames, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/activity-swimlanes.json', import.meta.url)));
const bounds = ({ x, y, width, height }) => ({ x, y, right: x + width, bottom: y + height });
const byId = (layout, id) => layout.nodes.find(item => item.node.id === id);
const edgeRoles = edges => edges.map(({ from, to, kind }) => [from, to, kind]);

test('the builder and JSON share explicit swimlane ordering and parent ownership', () => {
  const builder = diagram('activity', { title: example.title, seed: example.seed });
  builder.swimlane('depot', 'Depot').swimlane('sorting', 'Sorting')
    .within('depot', view => view.initial('arrive').action('weigh', 'Weigh the parcel'))
    .within('sorting', view => view.action('scan', 'Scan the label').final('stored'));
  for (const edge of example.edges) {
    builder.connect(edge.from, edge.to, edge.kind, edge.label ? { label: edge.label } : {});
  }
  const model = parseModel(example);
  assert.deepEqual(builder.build().swimlanes, model.swimlanes);
  assert.deepEqual(builder.build().nodes.toSorted((a, b) => a.id.localeCompare(b.id)),
    model.nodes.toSorted((a, b) => a.id.localeCompare(b.id)));
  assert.deepEqual(builder.build().edges, model.edges);
});

for (const renderer of rendererNames) {
  test(`lane order spans the flow direction in ${renderer}`, async () => {
    for (const direction of ['down', 'right', 'up', 'left']) {
      const columns = direction === 'down' || direction === 'up';
      const { layout, svg } = await render({ ...example, direction }, { renderer });
      const depot = bounds(byId(layout, 'depot'));
      const sorting = bounds(byId(layout, 'sorting'));
      if (columns) {
        assert.equal(depot.right, sorting.x);
        assert.deepEqual([depot.y, depot.bottom], [sorting.y, sorting.bottom]);
      } else {
        assert.equal(depot.bottom, sorting.y);
        assert.deepEqual([depot.x, depot.right], [sorting.x, sorting.right]);
      }
      for (const node of layout.nodes.filter(node => node.node.parent)) {
        const frame = bounds(byId(layout, node.node.parent));
        const cell = bounds(node);
        assert.ok(cell.x > frame.x && cell.right < frame.right);
        assert.ok(cell.y > frame.y && cell.bottom < frame.bottom);
      }
      assert.deepEqual(edgeRoles(layout.edges.map(item => item.edge)), edgeRoles(example.edges));
      assert.match(svg, new RegExp(`data-lane-axis="${columns ? 'column' : 'row'}"`));
      assert.match(svg, /Handoff/);
      const caption = bounds(layout.edges[1].labels[0]);
      if (columns) assert.ok(caption.x > depot.x && caption.right < depot.right);
      else assert.ok(caption.y > depot.y && caption.bottom < depot.bottom);
    }
  });
}

test('long flows and self-loops have finite orthogonal paths and preserve directed identities', async () => {
  const model = structuredClone(example);
  model.edges.push(
    { from: 'arrive', to: 'stored', kind: 'control-flow', label: 'Bypass' },
    { from: 'scan', to: 'scan', kind: 'control-flow', label: 'Retry' },
  );
  const { layout } = await render(model);
  for (const { points } of layout.edges) {
    assert.ok(points.length >= 2);
    points.forEach((point, index) => {
      assert.ok(Number.isFinite(point.x) && Number.isFinite(point.y));
      const previous = points[index - 1];
      if (previous) assert.ok(previous.x === point.x || previous.y === point.y);
    });
  }
  assert.deepEqual(edgeRoles(layout.edges.map(item => item.edge)), edgeRoles(model.edges));
});

test('lane declarations need root identities and workflows cannot connect frames', () => {
  const duplicate = validateModel({ ...example, swimlanes: ['depot', 'depot'] });
  assert.ok(duplicate.diagnostics.some(item => item.path === 'swimlanes.1'));
  const endpoint = validateModel({
    ...example, edges: [{ from: 'depot', to: 'scan', kind: 'control-flow' }],
  });
  assert.ok(endpoint.diagnostics.some(item => item.code === 'swimlane-endpoint'));
});
