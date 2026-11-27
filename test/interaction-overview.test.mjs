import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, parseModel, render, rendererNames, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/interaction-overview.json', import.meta.url), 'utf8'));

test('Interaction Overview references use the shared control-flow default', () => {
  assert.deepEqual(diagram('interaction-overview', { title: example.title })
    .initial('Start').node('interaction', 'Search', 'Look up availability')
    .decision('Ready', 'Reservation accepted?').node('interaction', 'Confirm', 'Send confirmation')
    .final('End').connect('Start', 'Search').connect('Search', 'Ready')
    .connect('Ready', 'Search', undefined, { guard: 'retry' })
    .connect('Ready', 'Confirm', undefined, { guard: 'accepted' })
    .connect('Confirm', 'End').build(), parseModel(example));
});

test('InteractionUse frames are specific to the overview registry', () => {
  assert.equal(validateModel({ ...example, type: 'activity' }).diagnostics[0].path, 'nodes.1.kind');
});

for (const renderer of rendererNames) test(`reference tabs and branching routes in ${renderer}`, async () => {
  const { layout, svg } = await render(example, { renderer });
  assert.equal((svg.match(/>ref<\/text>/g) ?? []).length, 2);
  assert.match(svg, /Look up availability/);
  assert.deepEqual(layout.edges.map(({ edge }) => edge), example.edges);
  assert.equal(layout.edges[3].labels[0].lines.join(' '), '[accepted]');
});
