import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, exportScxml, exportXmi, extractDiagramMetadata, render, validate } from '@inkstick/core';

const fixture = JSON.parse(await readFile(new URL('../examples/canonical-orthogonal-state-history.json', import.meta.url)));

test('orthogonal History draws one glyph per owner and depth outside both measured Region bands', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg, layout } = await render(fixture, { renderer, metadata: true });
    const shapes = layout.nodes.filter(({ node }) => node.kind === 'history' || node.kind === 'deep-history');
    assert.deepEqual(shapes.map(({ node }) => [node.parent, node.kind]), [
      ['Preparing', 'deep-history'], ['Preparing', 'history'],
    ]);
    const regions = layout.nodes.filter(({ node }) => node.kind === 'region');
    assert.ok(shapes.every(shape => regions.every(region => shape.y + shape.height < region.y)));
    assert.deepEqual(layout.separators.map(({ before, after, orientation }) => [before, after, orientation]), [
      ['Packing', 'Labeling', 'vertical'],
    ]);
    assert.equal(layout.edges[0].edge.to, layout.edges[2].edge.from);
    assert.ok(svg.includes('data-kind="deep-history"'));
    const metadata = extractDiagramMetadata(svg);
    assert.deepEqual(metadata.model.edges.map(({ from, to }) => [from, to]), fixture.edges.map(({ from, to }) => [from, to]));
    assert.equal(metadata.model.nodes.length, fixture.nodes.length);
  }
});

test('orthogonal History selectors preserve passive export data and reject unresolved executable export', () => {
  const result = exportScxml(fixture);
  assert.equal(result.diagnostics.filter(row => row.code === 'scxml-composite-history').length, 3);
  assert.match(result.xml, /targetHistory&quot;:&quot;deep/);
  assert.throws(() => exportScxml(fixture, { profile: 'statechart' }),
    error => error.diagnostics?.some(row => row.code === 'scxml-composite-history' && row.path === 'edges.0.targetHistory'));
  const xmi = exportXmi(fixture);
  assert.equal(xmi.diagnostics.filter(row => row.code === 'xmi-state-composite-history').length, 3);
});

test('canonical History requires a transition to a State owning two Regions', () => {
  const app = diagram('state').state('Paused').state('Preparing')
    .region('Packing', 'Packing', { parent: 'Preparing' }).region('Labeling', 'Labeling', { parent: 'Preparing' })
    .connect('Paused', 'Preparing', 'transition', { targetHistory: 'shallow' }).build();
  assert.equal(validate(app).ok, true);
  const bad = { ...app, nodes: app.nodes.filter(node => node.id !== 'Labeling') };
  assert.deepEqual(validate(bad).diagnostics.map(({ code, path }) => [code, path]), [
    ['state-history-selector', 'edges.0.targetHistory'],
  ]);
});
