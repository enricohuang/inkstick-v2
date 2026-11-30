import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { render, exportXmi } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/state-region-notes.json', import.meta.url), 'utf8'));
const byId = (layout, id) => layout.nodes.find(node => node.node.id === id);
const fits = (child, owner) => child.x >= owner.x && child.y >= owner.y &&
  child.x + child.width <= owner.x + owner.width && child.y + child.height <= owner.y + owner.height;

test('positioned State notes fit inside arranged Regions under both layout providers', async () => {
  for (const mode of ['stacked', 'side-by-side']) {
    for (const engine of ['graphviz', 'elk']) {
      const input = structuredClone(example);
      input.nodes[0].regionLayout = mode;
      input.layoutOptions = { engine };
      const { layout, svg } = await render(input);
      const review = byId(layout, 'Review');
      const retain = byId(layout, 'Retain');
      assert.ok(review.y + review.height <= byId(layout, 'Pending').y);
      assert.ok(retain.x >= byId(layout, 'Recorded').x + byId(layout, 'Recorded').width);
      assert.ok(fits(review, byId(layout, 'Queue')));
      assert.ok(fits(retain, byId(layout, 'Journal')));
      const [separator] = layout.separators;
      assert.deepEqual([separator.before, separator.after], ['Queue', 'Journal']);
      assert.match(svg, /data-node="Retain" data-kind="note"/);
      const authored = layout.edges.filter(edge => edge.derived === undefined);
      assert.deepEqual(authored.map(edge => [edge.edge.from, edge.edge.to, edge.edge.kind]), [['Pending', 'Sent', 'transition']]);
    }
  }
});

test('attached notes remain distinct Comments in State interchange', () => {
  const model = exportXmi(example);
  assert.equal(model.commentCount, 2);
  assert.equal(model.transitionCount, 1);
  assert.equal(model.stateCount, 4);
});
