import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { exportXmi, render, rendererNames } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/graph-unlinked-views.json', import.meta.url), 'utf8'));

for (const renderer of rendererNames) {
  test(`${renderer} retains links through a Port and its owning scope`, async () => {
    const { layout, svg } = await render(example, { renderer, metadata: false });
    assert.deepEqual(layout.nodes.map(entry => entry.node.id).sort(), ['Archive', 'Board', 'Depot', 'Desk']);
    const desk = layout.nodes.find(entry => entry.node.id === 'Desk');
    assert.deepEqual(desk.ports.map(port => port.id), ['send']);
    assert.match(svg, /Dispatch depot/);
    assert.match(svg, /publish receipt/);
    assert.match(svg, /Receipt archive/);
    assert.doesNotMatch(svg, /Overflow desk|Spare socket/);
    assert.deepEqual(exportXmi(example).model.edges.map(edge => edge.id), ['publication']);
  });
}

test('unlinked selection observes earlier removals and keeps hidden routes as connectivity', async () => {
  const target = { kind: 'port', owner: 'Desk', value: 'send' };
  const removeUnlinked = example.viewRules[0];
  const input = (action) => ({ ...example, viewRules: [{ action, selector: target }, removeUnlinked] });
  const hidden = await render(input('hide'), { metadata: false });
  assert.deepEqual(hidden.layout.nodes.map(entry => entry.node.id).sort(), ['Board', 'Depot', 'Desk']);
  assert.equal(hidden.layout.edges.length, 1);
  assert.doesNotMatch(hidden.svg, /publish receipt|Outbound queue/);
  const removed = await render(input('remove'), { metadata: false });
  assert.equal(removed.layout.nodes.length, 0);
  assert.equal(removed.layout.edges.length, 0);
  assert.equal(exportXmi(input('remove')).model.nodes.length, example.nodes.length);
});
