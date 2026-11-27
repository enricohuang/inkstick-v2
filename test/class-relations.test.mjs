import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, edgeNotation, parseText, render, rendererNames } from '@inkstick/core';

const cases = [
  ['A *-- B', 'composition', 'diamond-filled', 'none', false],
  ['A o-- B', 'aggregation', 'diamond', 'none', false],
  ['A --|> B', 'generalization', 'none', 'triangle', false],
  ['A ..|> B', 'realization', 'none', 'triangle', true],
  ['A ..> B', 'dependency', 'none', 'open', true],
  ['A --> B', 'directed-association', 'none', 'open', false],
];

test('Class textual relation forms lower to the corresponding native roles and view markers', () => {
  for (const [arrow, kind, source, target, dashed] of cases) {
    const [edge] = parseText(`diagram class\nclass A\nclass B\n${arrow}`).edges;
    assert.deepEqual(edge, { from: 'A', to: 'B', kind, layout: { direction: 'down', priority: 'normal' } });
    assert.deepEqual(edgeNotation(edge), { source, target, dashed });
  }
});

test('reversed text keeps the whole identity and reverses only placement', () => {
  const model = parseText('diagram class\nclass A\nclass B\nB --* A');
  const builder = diagram('class').node('class', 'A', undefined).node('class', 'B', undefined)
    .compose('A', 'B', { layout: { direction: 'up', priority: 'normal' } }).build();
  assert.deepEqual(model.edges, builder.edges);
  assert.equal(model.edges[0].from, 'A');
  assert.equal(model.edges[0].to, 'B');
});

test('both backends paint source diamonds from the same route endpoints', async () => {
  for (const renderer of rendererNames) {
    const r = await render('diagram class\nclass A\nclass B\nB --* A', { renderer });
    const [route] = r.layout.edges;
    const [owner, part] = r.layout.nodes;
    assert.equal(route.points[0].y, owner.y);
    assert.equal(route.points.at(-1).y, part.y + part.height);
    assert.match(r.svg, /data-kind="composition" data-source-marker="diamond-filled" data-target-marker="none"/);
  }
});

test('Class captions are canonical and measured in the routed scene', async () => {
  const source = await readFile(new URL('../examples/class-relations.ink', import.meta.url), 'utf8');
  const { layout, svg } = await render(source);
  const [edge] = layout.edges;
  assert.equal(edge.edge.label, 'catalogue');
  assert.deepEqual(edge.labels[0].lines, ['catalogue']);
  assert.ok(edge.labels[0].width > 12 && edge.labels[0].height > 0);
  assert.match(svg, />catalogue<\/text>/);
});
