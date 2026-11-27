import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, edgeNotation, parseModel, render, rendererNames, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/state.json', import.meta.url), 'utf8'));

test('State builders and canonical JSON share default transition roles', () => {
  const result = diagram('state', { title: example.title }).initial('Initialize')
    .state('Locked', 'Locked', { body: ['entry / secure door'] }).state('Pickup', 'Pickup', { body: ['entry / display instructions'] })
    .within('Pickup', builder => builder.state('Check', 'Checking code').state('Open', 'Door open')).final('Complete')
    .connect('Initialize', 'Locked')
    .connect('Locked', 'Check', undefined, { trigger: 'scan', guard: 'code active', effect: 'track attempt' })
    .connect('Check', 'Open', undefined, { trigger: 'accepted' }).connect('Open', 'Complete', undefined, { trigger: 'close door' }).build();
  assert.deepEqual(result, parseModel(example));
  assert.ok(result.edges.every(edge => edgeNotation(edge).target === 'open'));
});

test('State containment and connection validation retain canonical paths', () => {
  const result = validateModel({ type: 'state', nodes: [{ id: 'Start', kind: 'initial' }, { id: 'Child', kind: 'state', parent: 'Start' }],
    edges: [{ from: 'Child', to: 'Start', kind: 'control-flow' }] });
  assert.deepEqual(result.diagnostics.map(issue => [issue.code, issue.path]), [
    ['invalid-parent', 'nodes.1.parent'], ['notation', 'edges.0.kind'],
  ]);
});

for (const renderer of rendererNames) test(`compound State routes and behavior captions are visible in ${renderer}`, async () => {
  const { layout, svg } = await render(example, { renderer });
  const [, locked, outer, first, second] = layout.nodes;
  assert.match(svg, /entry \/ secure door/);
  assert.match(svg, /entry \/ display instructions/);
  assert.equal(layout.edges[1].labels[0].lines.join(' '), 'scan [code active] / track attempt');
  assert.equal(locked.compartments.length, 1);
  for (const child of [first, second]) {
    assert.ok(child.y > outer.y + outer.headerHeight + 30);
    assert.ok(child.x > outer.x && child.x + child.width < outer.x + outer.width);
  }
  assert.deepEqual(layout.edges.map(({ edge }) => [edge.from, edge.to]), example.edges.map(edge => [edge.from, edge.to]));
});

test('a self transition keeps the original state identity and a nonzero route', async () => {
  const model = diagram('state').state('Waiting').connect('Waiting', 'Waiting', undefined, { trigger: 'retry' }).build();
  const { layout } = await render(model);
  assert.equal(layout.edges[0].edge.from, layout.edges[0].edge.to);
  assert.ok(layout.edges[0].points.length > 2);
});
