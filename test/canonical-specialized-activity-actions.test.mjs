import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { actionTypes, activityViewShape, diagram, extractDiagramMetadata, parseModel, render, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/workflow-signal-actions.json', import.meta.url)));
const finite = ({ x, y }) => Number.isFinite(x) && Number.isFinite(y);

test('typed Action and ObjectNode fields select the four measured glyphs and keep the real endpoints', async () => {
  assert.deepEqual(actionTypes, ['send-signal', 'accept-event', 'accept-time-event']);
  assert.equal(activityViewShape({ kind: 'object-node' }), 'object');

  for (const direction of ['down', 'right', 'up', 'left']) for (const renderer of ['inkstick', 'excalidraw']) {
    const input = { ...example, direction };
    const result = await render(input, { renderer, metadata: true });
    const { layout, svg } = result;
    assert.deepEqual(extractDiagramMetadata(svg).model, parseModel(input));
    assert.deepEqual(layout.edges.map(({ edge }) => [edge.from, edge.to, edge.kind]), input.edges.map(edge => [edge.from, edge.to, edge.kind]));
    assert.ok(layout.edges.every(({ points }) => points.length >= 2 && points.every(finite)));
    const glyphs = [...svg.matchAll(/data-activity-shape="([^"]+)"/g)].map(match => match[1]).sort();
    assert.deepEqual(glyphs, ['accept-event', 'object-signal', 'send-signal', 'time-event']);
    const timer = layout.nodes.find(({ node }) => node.id === 'wait');
    const center = timer.x + timer.width / 2;
    const lowerBand = timer.y + timer.height - 38;
    const arrowContacts = [layout.edges[3].points.at(-1), layout.edges[4].points[0]];
    for (const point of arrowContacts) {
      assert.ok(Math.abs(point.x - center) <= 17 + 1e-6, direction + ' ' + renderer + ' timer horizontal contact');
      assert.ok(point.y >= lowerBand - 1e-6 && point.y <= lowerBand + 34 + 1e-6,
        direction + ' ' + renderer + ' timer vertical contact');
    }
  }
});

test('the builder preserves typed fields through an Interaction Overview and dedicated ObjectFlows', async () => {
  const input = diagram('interaction-overview', { direction: 'right' })
    .action('receive', 'Accept dispatch', { actionType: 'accept-event' })
    .objectNode('parcel', 'parcel: Dispatch', { objectNodeNotation: 'signal' })
    .action('time', 'Accept deadline', { actionType: 'accept-time-event' })
    .connect('receive', 'parcel', 'object-flow').connect('parcel', 'time', 'object-flow');
  const result = await render(input);
  assert.match(result.svg, /data-activity-shape="object-signal"/);
  assert.match(result.svg, /data-activity-shape="time-event"/);
  assert.deepEqual(result.layout.edges.map(edge => edge.edge.kind), ['object-flow', 'object-flow']);
});

test('activity specializations respect owners and native UML edition policy', () => {
  const wrongOwner = validateModel({ type: 'flowchart', nodes: [{ id: 'a', kind: 'process', actionType: 'send-signal' }] });
  assert.ok(wrongOwner.diagnostics.some(row => row.code === 'action-type-owner'));
  const shapeOwner = validateModel({ type: 'activity', nodes: [{ id: 'a', kind: 'action', objectNodeNotation: 'signal' }] });
  assert.ok(shapeOwner.diagnostics.some(row => row.code === 'object-node-notation-owner'));
  const legacy = validateModel({ type: 'activity', umlVersion: '1.5',
    nodes: [{ id: 'a', kind: 'action', label: 'Notify docks', actionType: 'send-signal' }] });
  assert.ok(legacy.diagnostics.some(row => row.code === 'uml-version-feature' && row.path === 'nodes.0.actionType'));
  const compartment = validateModel({ type: 'activity',
    nodes: [{ id: 'a', kind: 'action', label: 'Notify docks', actionType: 'send-signal', body: ['Class-like row'] }] });
  assert.ok(compartment.diagnostics.some(row => row.code === 'activity-shape-body'));
});
