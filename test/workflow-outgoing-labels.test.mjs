import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { applyStyleRules, diagram, extractDiagramMetadata, parseModel, render, renderText, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/workflow-outgoing-label.json', import.meta.url)));
const [initial, decision, action] = example.nodes;
const label = 'Await a supervisor';

function crossesCaption(a, b, box) {
  if (a.x === b.x) return a.x > box.x && a.x < box.x + box.width &&
    Math.max(a.y, b.y) > box.y && Math.min(a.y, b.y) < box.y + box.height;
  return a.y > box.y && a.y < box.y + box.height &&
    Math.max(a.x, b.x) > box.x && Math.min(a.x, b.x) < box.x + box.width;
}

test('an outgoing label reserves measured space without enlarging its decision or intercepting a real shaft', async () => {
  const { outgoingLabel, outgoingLabelStyle, ...baseDecision } = decision;
  for (const direction of ['down', 'up', 'right', 'left']) {
    const input = { ...example, direction };
    for (const renderer of ['inkstick', 'excalidraw']) {
      const control = await render({ ...input, nodes: [initial, baseDecision, action] }, { renderer });
      const original = control.layout.nodes.find(({ node }) => node.id === 'review');
      const { layout, svg } = await render(input, { renderer, metadata: true });
      const body = layout.nodes.find(({ node }) => node.id === 'review');
      const [caption] = layout.annotations;
      assert.deepEqual([body.width, body.height], [original.width, original.height]);
      assert.equal(caption.role, 'outgoing-label');
      assert.equal(caption.node, 'review');
      assert.deepEqual(caption.lines, [label]);
      assert.ok(caption.x >= 0 && caption.y >= 0 && caption.x + caption.width <= layout.width && caption.y + caption.height <= layout.height);
      assert.ok(direction === 'down' ? body.y + body.height < caption.y : direction === 'up' ? caption.y + caption.height < body.y :
        direction === 'right' ? body.x + body.width < caption.x : caption.x + caption.width < body.x);
      assert.equal(svg.includes('data-node-annotation="review" data-annotation-role="outgoing-label"'), true);
      assert.deepEqual(extractDiagramMetadata(svg).model, parseModel(input));
      assert.equal(layout.edges.length, 2);
      for (const { points, edge } of layout.edges) for (let i = 1; i < points.length; i++) {
        assert.ok(!crossesCaption(points[i - 1], points[i], caption), direction + ' ' + renderer + ' ' + edge.id);
      }
    }
  }
  assert.match((await renderText(example)).text, /Await a supervisor/);
});

test('outgoing label typography inherits a flow style and follows its visible lane owner', async () => {
  const input = diagram('activity', { direction: 'down', styleRules: [
    { selector: { target: 'edge', kind: 'control-flow' }, style: { text: { font: 'mono', size: 24, color: 'red' } } },
  ] }).swimlane('queue', 'Queue').within('queue', view => view
    .action('receive', 'Receive')
    .decision('check', 'Review?', { outgoingLabel: 'Await review', outgoingLabelStyle: { color: 'navy' } }))
    .connect('receive', 'check', 'control-flow').build();
  const styled = applyStyleRules(input);
  const node = styled.nodes.find(node => node.id === 'check');
  assert.deepEqual(node.outgoingLabelStyle, { font: 'mono', size: 24, color: 'navy' });
  const { svg, layout } = await render(input);
  assert.match(svg, /Await review/);
  const lane = layout.nodes.find(({ node }) => node.id === 'queue');
  const [annotation] = layout.annotations;
  assert.ok(annotation.y + annotation.height < lane.y + lane.height);
  assert.ok(annotation.x > lane.x && annotation.x + annotation.width < lane.x + lane.width);
  const viewRules = [{ action: 'hide', selector: { kind: 'id', value: 'check' } }];
  const hidden = await render({ ...input, viewRules });
  assert.doesNotMatch(hidden.svg, /data-annotation-role="outgoing-label"/);
  assert.equal(hidden.layout.annotations.length, 1);
});

test('outgoing labels are strict view data for workflow decisions', () => {
  const invalidOwner = validateModel({ ...example, nodes: [initial, { ...decision, kind: 'action' }, action] });
  assert.ok(invalidOwner.diagnostics.some(row => row.code === 'outgoing-label-owner'));
  const invalidStyle = validateModel({ ...example, nodes: [initial, { ...decision, outgoingLabel: undefined }, action] });
  assert.ok(invalidStyle.diagnostics.some(row => row.code === 'outgoing-label-style'));
  for (const outgoingLabel of ['', '  ', 7])
    assert.equal(validateModel({ ...example, nodes: [initial, { ...decision, outgoingLabel }, action] }).ok, false);
});
