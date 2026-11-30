import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { diagram, extractDiagramMetadata, parseModel, render, renderText, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/workflow-jump-bindings.json', import.meta.url)));
const model = parseModel(example);
const marks = svg => [...svg.matchAll(/<g[^>]*data-flow-view="flow-jump"[^>]*>/g)].map(row => row[0]);

test('bound and unbound transfers share measured anchor placement and preserve authored relationships', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg, layout } = await render(model, { renderer, metadata: true });
    assert.deepEqual(extractDiagramMetadata(svg).model, model);
    assert.deepEqual(layout.nodes.map(({ node }) => node.id).sort(), ['check', 'open', 'record']);
    assert.deepEqual(layout.flowAnchors.map(({ anchor }) => anchor.id).sort(), ['manualQueue', 'returnPoint']);
    const transfers = layout.edges.filter(({ derived }) => derived === 'flow-jump');
    assert.deepEqual(transfers.map(({ edge, semanticEdge }) => [edge.from, edge.to, semanticEdge]),
      [['check', 'returnPoint', 'retry'], ['check', 'manualQueue', undefined]]);
    assert.equal(layout.edges.some(({ edge }) => edge.from === 'check' && edge.to === 'record'), false);
    const landing = layout.edges.filter(({ edge }) => edge.from === 'returnPoint' && edge.to === 'record');
    assert.equal(landing.length, 1);
    assert.equal(landing[0].edge.kind, 'object-flow');
    const groups = marks(svg);
    assert.equal(groups.filter(row => row.includes('data-target-marker="open"')).length, 1);
    assert.equal(groups.filter(row => row.includes('data-target-marker="none"')).length, 1);
    assert.match(svg, /Escalate \[mismatch\]/);
    assert.match(svg, /Return for review/);
  }
  assert.match((await renderText(model)).text, /Escalate/);
});

test('the builder binds a source anchor through real predecessors and keeps its caption at the real entry', async () => {
  const input = diagram('activity')
    .action('evaluate', 'Evaluate')
    .objectNode('report', 'Audit report')
    .flowAnchor('source', { after: ['evaluate'] })
    .flowAnchor('destination', { before: 'report' })
    .connect('evaluate', 'report', 'object-flow', {
      id: 'deliver', endNotation: { source: 'half-arrow-counterclockwise', target: 'filled-arrow' },
    })
    .flowJump('source', 'destination', { edge: 'deliver', guard: 'ready', guardDisplay: 'plain', label: 'Submit' });
  const { svg, layout } = await render(input);
  const route = layout.edges.filter(({ derived }) => derived?.startsWith('flow-'));
  const entry = route.find(({ edge }) => edge.from === 'evaluate' && edge.to === 'source');
  assert.equal(entry.edge.label, 'Submit');
  assert.equal(route.filter(({ edge }) => edge.label === 'Submit').length, 1);
  const landing = route.find(({ edge }) => edge.from === 'destination' && edge.to === 'report');
  assert.equal(landing.edge.endNotation.target, 'filled-arrow');
  assert.equal(marks(svg).filter(row => row.includes('data-semantic-edge="deliver"')).length, 1);
  assert.equal((svg.match(/data-target-marker="arrow-filled"/g) ?? []).length, 1);
});

test('jump references reject unknown endpoints, mismatched origins and duplicate bindings', () => {
  const cases = [
    [{ from: 'check', to: 'absent' }, 'flow-jump-target', 'to'],
    [{ from: 'missing', to: 'returnPoint' }, 'flow-jump-source', 'from'],
    [{ from: 'open', to: 'returnPoint', edge: 'retry' }, 'flow-jump-edge', 'edge'],
    [{ from: 'check', to: 'manualQueue', edge: 'retry' }, 'flow-jump-edge', 'edge'],
  ];
  for (const [jump, code, field] of cases) {
    const result = validateModel({ ...example, flowJumps: [jump] });
    assert.equal(result.ok, false);
    assert.ok(result.diagnostics.some(row => row.code === code && row.path === 'flowJumps.0.' + field));
  }
  const result = validateModel({ ...example, flowJumps: [example.flowJumps[0], example.flowJumps[0]] });
  assert.ok(result.diagnostics.some(row => row.code === 'flow-jump-edge' && row.path === 'flowJumps.1.edge'));
});
