import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { render, stateBoundaryOwners, validate } from '@inkstick/core';

const near = (a, b) => Math.abs(a - b) < 1e-6;

test('a Region shares exact boundary receptions across independent renderer fonts and orientations', async () => {
  const source = JSON.parse(await readFile(new URL('../examples/state-boundary-receptions.json', import.meta.url), 'utf8'));
  const expected = validate(source).diagram;
  assert.deepEqual([...stateBoundaryOwners(expected)], [
    ['Arrival', 'Intake'], ['Package', 'Intake'], ['Results', 'Review'], ['Departure', 'Review'],
  ]);
  for (const renderer of ['inkstick', 'excalidraw']) {
    for (const direction of ['right', 'down']) {
      const { layout } = await render({ ...source, direction }, { renderer });
      const nodes = new Map(layout.nodes.map(placed => [placed.node.id, placed]));
      for (const [id, ownerId] of stateBoundaryOwners(expected)) {
        const placed = nodes.get(id), owner = nodes.get(ownerId);
        const east = ['Results', 'Departure'].includes(id);
        const center = east ? placed.x + placed.width : placed.x;
        const y = placed.y + (placed.node.stateNotation ? 10 : 15);
        const half = id === 'Package' ? 10 : id === 'Results' ? 32 : 15;
        assert.ok(near(center, east ? owner.x + owner.width : owner.x));
        assert.ok(placed.y >= owner.y + owner.headerHeight && placed.y + placed.height <= owner.y + owner.height);
        assert.equal(placed.node.parent, ownerId);
        for (const item of layout.edges) {
          const contact = item.edge.from === id ? item.points[0] : item.edge.to === id ? item.points.at(-1) : undefined;
          if (contact) assert.ok(near(contact.y, y) && near(Math.abs(contact.x - center), half));
        }
      }
      assert.ok(near(nodes.get('Arrival').x, nodes.get('Package').x));
      assert.ok(nodes.get('Arrival').y + nodes.get('Arrival').height < nodes.get('Package').y);
      assert.deepEqual(layout.edges.map(({ edge }) => edge), expected.edges);
    }
  }
});

test('entry points outside a frame remain free while nested pins use the nearest drawn owner', async () => {
  const source = {
    type: 'state', nodes: [
      { id: 'Outside', kind: 'entry-point' },
      { id: 'Session', kind: 'state' },
      { id: 'Frame', kind: 'group', descriptionShape: 'frame', parent: 'Session' },
      { id: 'Signal', kind: 'state', stateNotation: 'output-pin', parent: 'Frame' },
    ],
    edges: [{ from: 'Outside', to: 'Signal', kind: 'transition' }],
  };
  const { layout } = await render(source);
  const [outside, session, frame, signal] = layout.nodes;
  assert.equal(outside.stateBoundary, undefined);
  assert.equal(signal.stateBoundary, 'east');
  assert.ok(near(signal.x + signal.width, frame.x + frame.width));
  assert.ok(signal.x + signal.width < session.x + session.width);
  assert.deepEqual([...stateBoundaryOwners(validate(source).diagram)], [['Signal', 'Frame']]);
});
