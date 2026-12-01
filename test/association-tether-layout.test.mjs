import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { parseDiagram, render, rendererNames } from '@inkstick/core';

const nodes = ['Parcel', 'Scan', 'Receipt'].map(id => ({ id, kind: 'class' }));
const model = attachment => ({
  type: 'class', direction: 'right', nodes,
  edges: [{ from: 'Scan', to: 'Parcel', kind: 'association', associationAttachment: { node: 'Receipt', ...attachment } }],
});
const boxed = (layout, id) => layout.nodes.find(node => node.node.id === id);
const gap = (from, to, direction) => {
  switch (direction) {
    case 'right': return to.x - (from.x + from.width);
    case 'left': return from.x - (to.x + to.width);
    case 'down': return to.y - (from.y + from.height);
    case 'up': return from.y - (to.y + to.height);
  }
};

for (const renderer of rendererNames) {
  for (const direction of ['left', 'right', 'up', 'down']) {
    test(renderer + ' applies attachment placement ' + direction, async () => {
      const { layout } = await render(model({ layout: { direction } }), { renderer });
      for (const id of ['Parcel', 'Scan'])
        assert.ok(gap(boxed(layout, id), boxed(layout, 'Receipt'), direction) > 0);
      assert.deepEqual([layout.edges[0].edge.from, layout.edges[0].edge.to], ['Scan', 'Parcel']);
      const [tether] = layout.associationClassLinks;
      const contact = tether.points[0];
      const route = layout.edges[0].points;
      assert.ok(route.slice(1).some((next, i) => {
        const start = route[i];
        return Math.abs((next.x - start.x) * (contact.y - start.y) -
          (next.y - start.y) * (contact.x - start.x)) < 0.0001
          && (contact.x - start.x) * (contact.x - next.x) <= 0
          && (contact.y - start.y) * (contact.y - next.y) <= 0;
      }));
    });
  }
}

test('longer tethers reserve extra space and do so across package scopes', async () => {
  const file = new URL('../examples/association-tether-layout.json', import.meta.url);
  const example = JSON.parse(await readFile(file, 'utf8'));
  const { layout, svg } = await render(example);
  example.edges[0].associationAttachment.layout.length = 2;
  const { layout: short } = await render(example);
  const whitespace = value => gap(boxed(value, 'Intake'), boxed(value, 'Archive'), 'left');
  assert.ok(whitespace(layout) > whitespace(short));
  assert.match(svg, /data-association-attachment="Receipt"/);
  assert.match(svg, />archive record<\/text>/);
});

test('an explicit normal hint yields to strong attachment placement', async () => {
  const input = model({ layout: { direction: 'down', priority: 'strong' } });
  input.edges.push({ from: 'Scan', to: 'Receipt', kind: 'association', layout: { direction: 'up', priority: 'normal' } });
  const { layout } = await render(input);
  assert.ok(gap(boxed(layout, 'Scan'), boxed(layout, 'Receipt'), 'down') > 0);
  assert.ok(gap(boxed(layout, 'Parcel'), boxed(layout, 'Receipt'), 'down') > 0);
});

test('rankConstraint false retains the layout data and ignores its placement', async () => {
  const input = model({ rankConstraint: false, layout: { direction: 'up', length: 15 } });
  const { layout } = await render(input);
  const { layout: unranked } = await render(model({ rankConstraint: false }));
  const summarize = ({ nodes, edges }) => [nodes.map(({ x, y, width, height }) => [x, y, width, height]), edges[0].points];
  assert.deepEqual(summarize(layout), summarize(unranked));
  assert.deepEqual(parseDiagram(input).edges[0].associationAttachment.layout, { direction: 'up', length: 15 });
  assert.throws(() => parseDiagram(model({ layout: { direction: 'left', length: 0 } })));
});
