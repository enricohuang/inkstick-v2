import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, createMemoryIncludeResolver, extractDiagramMetadata, parseText, render } from '@inkstick/core';

const sample = await readFile(new URL('../examples/source-legacy-arrow-styles.ink', import.meta.url), 'utf8');

test('classic shaft appearance and caption preserve the authored control flow', async () => {
  const model = parseText(sample);
  assert.deepEqual(model.edges.slice(1, 3).map(({ from, to, label, style }) => [from, to, label, style]), [
    ['check', 'approve', 'seal intact', { color: '#add8e6', line: 'dashed' }],
    ['approve', 'file', 'signed', { color: '#2e8b57', width: 3 }],
  ]);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg } = await render(sample, { renderer, metadata: true });
    assert.deepEqual(extractDiagramMetadata(svg).model, model);
    assert.match(svg, /seal intact/);
  }
});

test('classic dot, explicit line, rank and per-edge placement are independent', () => {
  const model = parseText('left to right direction\n(*) .[plain,#Blue,norank]up.>[check] "Review" as review\nreview .> (*)');
  const [review, finish] = model.edges;
  assert.equal(review.to, 'review');
  assert.equal(review.layout.direction, 'left');
  assert.equal(review.rankConstraint, false);
  assert.deepEqual(review.style, { color: '#0000ff', line: 'solid' });
  assert.equal(finish.from, 'review');
  assert.deepEqual(finish.style, { line: 'dotted' });
  assert.equal(finish.layout.direction, 'down');
});

test('classic style diagnostics stay at the original token in an include', () => {
  const source = '  A -[dotted,dashed]-> B';
  const result = compileText('(*) --> A\n!include arrow.ink', {
    include: createMemoryIncludeResolver({ 'arrow.ink': source }),
  });
  assert.equal(result.ok, false);
  assert.deepEqual(result.diagnostics.map(d => [d.code, d.location.file, d.location.column]),
    [['text-syntax', 'arrow.ink', source.indexOf('dashed') + 1]]);
  const empty = compileText('(*) -[]-> A');
  assert.equal(empty.diagnostics[0].location.column, 7);
  const label = compileText('(*) -[node]->[caption] A');
  assert.equal(label.ok, true);
  assert.deepEqual(label.diagnostics.map(d => [d.code, d.location.column]), [['text-label-placement-noop', 7]]);
});
