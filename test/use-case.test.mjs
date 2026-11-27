import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, edgeNotation, parseModel, render, rendererNames, validateModel } from '@inkstick/core';

const fixture = JSON.parse(await readFile(new URL('../examples/use-case.json', import.meta.url), 'utf8'));

test('Use Case builder and JSON preserve the subject and Include/Extend directions', () => {
  const built = diagram('use-case', { title: fixture.title }).actor('Recipient').node('system', 'Locker', 'Parcel locker')
    .within('Locker', builder => builder.usecase('Collect', 'Collect parcel').usecase('Verify', 'Verify pickup code').usecase('Help', 'Request help'))
    .associate('Recipient', 'Collect').connect('Collect', 'Verify', 'include')
    .connect('Help', 'Collect', 'extend', { guard: 'code rejected' }).build();
  assert.deepEqual(built, parseModel(fixture));
  for (const edge of built.edges.slice(1)) assert.deepEqual(edgeNotation(edge), { source: 'none', target: 'open', dashed: true });
});

test('Include and Extend require use case endpoints', () => {
  const result = validateModel({ ...fixture, edges: [{ from: 'Recipient', to: 'Collect', kind: 'include' }] });
  assert.deepEqual(result.diagnostics.map(({ code, path }) => [code, path]), [['usecase-relationship', 'edges.0']]);
});

for (const renderer of rendererNames) test(`Use Case relationships meet the visible ellipses in ${renderer}`, async () => {
  const { layout, svg } = await render(fixture, { renderer });
  const [, subject, ...children] = layout.nodes;
  assert.match(svg, /data-use-case-symbol="actor"/);
  assert.match(svg, /data-use-case-symbol="subject"/);
  assert.match(svg, />«include»<\/text>/);
  assert.match(svg, /«extend»/);
  assert.match(svg, /\[code rejected\]/);
  assert.ok(children.every(node => node.x > subject.x && node.y > subject.y + subject.headerHeight));
  const nodes = new Map(layout.nodes.map(node => [node.node.id, node]));
  for (const { edge, points } of layout.edges) {
    const target = nodes.get(edge.to);
    const end = points.at(-1);
    const rx = target.width / 2, ry = target.height / 2;
    const radius = ((end.x - (target.x + rx)) / rx) ** 2 + ((end.y - (target.y + ry)) / ry) ** 2;
    assert.ok(Math.abs(radius - 1) < 0.001);
  }
  assert.equal((await render(fixture, { renderer })).svg, svg);
});

test('an optional custom relationship caption can suppress the keyword', async () => {
  const source = structuredClone(fixture);
  source.edges[1].showKindLabel = false;
  source.edges[1].label = 'Authenticate pickup';
  const { svg, layout } = await render(source);
  assert.equal(layout.edges[1].edge.kind, 'include');
  assert.match(svg, /Authenticate pickup/);
  assert.doesNotMatch(svg, /«include»/);
});
