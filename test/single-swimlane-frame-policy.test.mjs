import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { Resvg } from '@resvg/resvg-js';
import { diagram, extractDiagramMetadata, render, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/workflow-single-swimlane.json', import.meta.url), 'utf8'));
const plain = { ...example, swimlanes: undefined, layoutOptions: undefined,
  nodes: example.nodes.slice(1).map(node => node.parent === 'intake' ? { ...node, parent: undefined } : node) };

for (const renderer of ['inkstick', 'excalidraw']) {
  test(`${renderer} keeps exact workflow geometry and pixels under a hidden lane`, async () => {
    for (const direction of ['down', 'right', 'up', 'left']) {
      const body = await render({ ...plain, direction }, { renderer });
      const owned = await render({ ...example, direction }, { renderer, metadata: true });
      const { layout, svg } = owned;
      const virtual = layout.nodes.find(node => node.node.id === 'intake');
      assert.equal(virtual.laneFrame, false);
      assert.equal(virtual.laneHeader, 0);
      assert.deepEqual(virtual.header, []);
      assert.ok(!svg.includes('data-node="intake"'));
      assert.ok(svg.includes('data-node="review"'));
      assert.deepEqual([owned.width, owned.height], [body.width, body.height]);
      const geometry = view => view.nodes.filter(row => row.node.id !== 'intake').map(({ node, x, y, width, height }) =>
        [node.id, x, y, width, height]);
      assert.deepEqual(geometry(layout), geometry(body.layout));
      assert.deepEqual(layout.edges.map(edge => edge.points), body.layout.edges.map(edge => edge.points));
      assert.ok(Buffer.from(new Resvg(svg).render().pixels).equals(Buffer.from(new Resvg(body.svg).render().pixels)));
      const metadata = extractDiagramMetadata(svg).model;
      assert.deepEqual(metadata.swimlanes, ['intake']);
      assert.equal(metadata.nodes.find(node => node.id === 'review').parent, 'intake');
    }
  });
}

test('a visible single frame or a second empty lane still reserves its heading', async () => {
  for (const policy of ['always', undefined]) {
    const { svg } = await render({ ...example, layoutOptions: { swimlaneFrames: policy } });
    assert.ok(svg.includes('data-node="intake"'));
    assert.ok(svg.includes('Cold storage staff'));
  }
  const second = { ...example, swimlanes: [...example.swimlanes, 'dispatch'],
    nodes: [...example.nodes, { id: 'dispatch', kind: 'swimlane', label: 'Dispatch desk' }] };
  const { svg } = await render(second);
  assert.ok(svg.includes('Cold storage staff') && svg.includes('Dispatch desk'));
});

test('virtual frames retain flow anchors and the strict builder option', async () => {
  const model = diagram('activity', { layoutOptions: { swimlaneFrames: 'multiple' } })
    .swimlane('owner', 'Owner').within('owner', lane => lane.initial('s').action('review', 'Review').final('f'))
    .connect('s', 'review').connect('review', 'f').build();
  const inspected = { ...model, flowAnchors: [{ id: 'at-review', parent: 'owner', before: 'review', after: ['s'] }] };
  const { layout } = await render(inspected);
  assert.deepEqual(layout.flowAnchors[0].anchor, inspected.flowAnchors[0]);
  assert.equal(layout.nodes.find(node => node.node.id === 'review').node.parent, 'owner');
  const invalid = validateModel({ type: 'class', nodes: [{ id: 'item', kind: 'class' }], layoutOptions: { swimlaneFrames: 'multiple' } });
  assert.ok(invalid.diagnostics.some(issue => issue.code === 'swimlane-layout' && issue.path === 'layoutOptions.swimlaneFrames'));
});
