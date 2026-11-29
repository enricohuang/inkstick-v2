import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, exportXmi, render, rendererNames } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/state-description-panes.json', import.meta.url), 'utf8'));

test('State XMI retains the rendering policy and keeps the frame as a comment', () => {
  const model = diagram('state', { stateDescription: 'nonempty' }).description('frame', 'desk', 'Intake desk')
    .within('desk', builder => builder.state('empty').state('review', 'Review', { body: ['entry / inspect'] }))
    .connect('empty', 'review', 'transition').build();
  const packet = exportXmi(model);
  assert.deepEqual([packet.stateCount, packet.transitionCount, packet.commentCount], [2, 1, 1]);
  assert.equal(packet.model.stateDescription, 'nonempty');
  assert.deepEqual(packet.model.nodes[2].body, ['entry / inspect']);
});

for (const renderer of rendererNames) {
  test(`${renderer} folds only the empty leaf compartment while preserving scope and transition ownership`, async () => {
    const defaults = await render({ ...example, stateDescription: undefined }, { renderer });
    const compact = await render(example, { renderer });
    const [frame, queued, review] = compact.layout.nodes;
    const defaultQueued = defaults.layout.nodes[1];
    assert.equal(queued.width, 144);
    assert.equal(queued.height, queued.headerHeight);
    assert.equal(defaultQueued.height, defaultQueued.headerHeight + 40);
    assert.equal(review.compartments[0].length, 2);
    assert.equal(review.height, review.headerHeight + 66);
    assert.ok(queued.y >= frame.y + frame.headerHeight + 20);
    assert.match(defaults.svg, /data-state-description="queued" data-state-description-divider="header"/);
    assert.doesNotMatch(compact.svg, /data-state-description="queued"/);
    assert.match(compact.svg, /data-state-description="review" data-state-description-divider="header"/);
    assert.deepEqual(compact.layout.edges.map(({ edge }) => [edge.from, edge.to, edge.kind]), [['queued', 'review', 'transition']]);
  });

  test(`${renderer} draws the child divider below every authored composite State row`, async () => {
    const input = { type: 'state', nodes: [
      { id: 'review', kind: 'state', container: true, attributes: ['receipt approved'] },
    ] };
    const { svg, layout } = await render(input, { renderer });
    const [review] = layout.nodes;
    assert.equal(review.height, review.headerHeight + 40 + 50);
    assert.deepEqual(review.compartments[0].map(row => row.text), ['receipt approved']);
    assert.match(svg, /data-state-description-divider="header"/);
    assert.match(svg, /data-state-description-divider="children"/);
  });
}
