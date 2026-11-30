import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { diagram, extractDiagramMetadata, parseModel, render, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/workflow-flow-anchors.json', import.meta.url)));
const vertex = (id, kind = 'action') => ({ id, kind });
const ordered = {
  type: 'activity',
  nodes: [vertex('verify'), vertex('record')],
  flowAnchors: [{ id: 'receive', after: ['verify'] }, { id: 'accept', after: ['receive'], before: 'record' }],
};

test('workflow anchors provide invisible lane positions while canonical edges and metadata stay authored', async () => {
  const model = parseModel(example);
  const builder = diagram('activity', { title: model.title, seed: model.seed })
    .swimlane('review', 'Review').swimlane('release', 'Release')
    .within('review', view => view.initial('start').action('verify', 'Verify checks').flowAnchor('handoff', { after: ['verify'] }))
    .within('release', view => view.action('record', 'Record sign-off').final('finish')
      .flowAnchor('signOff', { after: ['handoff'], before: 'record' }))
    .connect('start', 'verify', 'control-flow', { id: 'begin' })
    .connect('record', 'finish', 'control-flow', { id: 'close' });
  assert.deepEqual(builder.build().flowAnchors, model.flowAnchors);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg, layout } = await render(builder, { renderer, metadata: true });
    assert.deepEqual(extractDiagramMetadata(svg).model, model);
    assert.deepEqual(layout.nodes.map(({ node }) => node.id).sort(), model.nodes.map(node => node.id).sort());
    assert.deepEqual(layout.edges.filter(({ derived }) => !derived).map(({ edge }) => edge), model.edges);
    for (const { anchor, x, y } of layout.flowAnchors) {
      const lane = layout.nodes.find(({ node }) => node.id === anchor.parent);
      assert.ok(lane.x < x && x < lane.x + lane.width);
      assert.ok(lane.y < y && y < lane.y + lane.height);
    }
    assert.equal(layout.edges.filter(({ derived, edge }) => derived === 'flow-anchor' && edge.style.hidden).length, 3);
    assert.doesNotMatch(svg, /data-(?:node|edge-(?:source|target))="(?:handoff|signOff)"/);
  }
});

test('successive unpainted positions follow measured ranks and removed predecessors drop dependents', async () => {
  for (const direction of ['down', 'right', 'up', 'left']) {
    const { layout } = await render({ ...ordered, direction });
    const axis = direction === 'down' || direction === 'up' ? 'y' : 'x';
    const sign = direction === 'left' || direction === 'up' ? -1 : 1;
    const center = id => {
      const box = layout.nodes.find(({ node }) => node.id === id);
      return box[axis] + (axis === 'x' ? box.width : box.height) / 2;
    };
    const coordinates = [center('verify'), ...layout.flowAnchors.map(anchor => anchor[axis]), center('record')];
    for (let index = 1; index < coordinates.length; index++)
      assert.ok(sign * coordinates[index - 1] < sign * coordinates[index]);
  }
  const { layout } = await render({
    ...ordered, viewRules: [{ action: 'remove', selector: { kind: 'id', value: 'verify' } }],
  });
  assert.equal(layout.flowAnchors?.length ?? 0, 0);
  assert.deepEqual(layout.nodes.map(({ node }) => node.id), ['record']);
});

test('anchors reject duplicate, unknown, non-workflow and cyclic placement references', () => {
  const invalid = [
    [{ ...ordered, flowAnchors: [{ id: 'verify' }] }, 'flow-anchor-duplicate', 'flowAnchors.0.id'],
    [{ ...ordered, flowAnchors: [{ id: 'position', after: ['missing'] }] }, 'flow-anchor-reference', 'flowAnchors.0.after.0'],
    [{ ...ordered, flowAnchors: [{ id: 'position', after: ['verify', 'verify'] }] }, 'flow-anchor-duplicate', 'flowAnchors.0.after.1'],
    [{ ...ordered, flowAnchors: [{ id: 'position', before: 'position' }] }, 'flow-anchor-reference', 'flowAnchors.0.before'],
    [{ ...ordered, flowAnchors: [{ id: 'position', parent: 'verify' }] }, 'flow-anchor-parent', 'flowAnchors.0.parent'],
    [{ ...ordered, flowAnchors: [{ id: 'position', after: ['next'] }, { id: 'next', after: ['position'] }] },
      'flow-anchor-cycle', 'flowAnchors.0.after'],
    [{ ...example, flowAnchors: [{ id: 'position' }] }, 'flow-anchor-lane', 'flowAnchors.0.parent'],
    [{ ...ordered, type: 'class', nodes: [vertex('verify', 'class'), vertex('record', 'class')] }, 'flow-anchor-family', 'flowAnchors'],
    [{ ...ordered, nodes: [], emptyView: true }, 'empty-view-content', 'emptyView'],
  ];
  for (const [input, code, path] of invalid) {
    const { ok, diagnostics } = validateModel(input);
    assert.equal(ok, false, code);
    assert.ok(diagnostics.some(item => item.code === code && item.path === path), JSON.stringify(diagnostics));
  }
});
