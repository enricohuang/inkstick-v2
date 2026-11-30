import assert from 'node:assert/strict';
import test from 'node:test';
import { diagram, parseModel, render } from '@inkstick/core';

test('workflow control methods preserve ownership, labels, styles and fluent chaining', async () => {
  const builder = diagram('activity');
  builder.swimlane('desk').within('desk', lane => {
    assert.equal(lane.connector('check', undefined, { style: { background: 'lightblue' } }), lane);
    assert.equal(lane.synchronization('bar'), lane);
  }).connect('check', 'bar');
  const model = builder.build();
  assert.deepEqual(model, parseModel({ type: 'activity', swimlanes: ['desk'], nodes: [
    { id: 'desk', kind: 'swimlane', label: 'desk' },
    { id: 'check', kind: 'flow-connector', parent: 'desk', label: 'check', style: { background: 'lightblue' } },
    { id: 'bar', kind: 'synchronization', parent: 'desk', label: '' },
  ], edges: [{ from: 'check', to: 'bar', kind: 'control-flow' }] }));
  const { svg } = await render(model);
  assert.match(svg, /data-node="check" data-kind="flow-connector"/);
  assert.match(svg, /data-node="bar" data-kind="synchronization"/);
});
