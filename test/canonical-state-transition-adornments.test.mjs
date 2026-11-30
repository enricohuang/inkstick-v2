import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, render } from '@inkstick/core';

const fixture = JSON.parse(await readFile(new URL('../examples/canonical-state-transition-adornments.json', import.meta.url)));

test('State transition adornments reserve drawn ink and preserve the measured semantic route', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const result = await render(fixture, { renderer });
    const control = await render({
      ...fixture, edges: fixture.edges.map(({ sourceDecoration, targetDecoration, ...edge }) => edge),
    }, { renderer });
    assert.deepEqual(result.layout.edges.map(({ points }) => points), control.layout.edges.map(({ points }) => points));
    assert.deepEqual(result.layout.edges.map(({ edge }) => [edge.from, edge.to, edge.kind]), [
      ['Prepared', 'Review', 'transition'], ['Review', 'Archived', 'transition'],
    ]);
    assert.ok(result.svg.includes('data-source-decoration="circled-cross"'));
    assert.equal([...result.svg.matchAll(/data-target-decoration="circle"/g)].length, 2);
    assert.ok(result.svg.includes('data-target-marker="open"'));
  }
});

test('head suppression and relationship validation preserve the canonical adornment controls', async () => {
  const graph = diagram('state')
    .state('Ready').state('Received')
    .connect('Ready', 'Received', 'transition', { targetDecoration: 'circle', style: { headColor: 'none' } })
    .build();
  assert.equal(graph.edges[0].targetDecoration, 'circle');
  const { svg } = await render(graph);
  assert.equal(svg.includes('data-target-decoration'), false);
  const parallel = await render({
    ...fixture, edges: [{ ...fixture.edges[0], style: { parallel: { shafts: [{ color: 'blue' }, { color: 'green' }] } } }],
  });
  assert.equal([...parallel.svg.matchAll(/data-target-decoration="circle"/g)].length, 1);
  assert.equal([...parallel.svg.matchAll(/data-arrow-shaft="/g)].length, 2);
  const nonState = diagram('class').class('Ready').class('Received')
    .connect('Ready', 'Received', 'association', { sourceDecoration: 'circled-cross' });
  assert.throws(() => nonState.build(), error =>
    error.diagnostics?.some(({ code, path }) => code === 'transition-decoration-owner' && path === 'edges.0'));
});
