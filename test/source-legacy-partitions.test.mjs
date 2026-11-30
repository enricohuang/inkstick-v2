import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, createMemoryIncludeResolver, extractDiagramMetadata, parseText, render } from '@inkstick/core';

const sample = await readFile(new URL('../examples/source-legacy-partitions.ink', import.meta.url), 'utf8');

test('classic partition reuse and nested first ownership survive cross-partition flow', async () => {
  const model = parseText(sample);
  const byLabel = new Map(model.nodes.map(node => [node.label, node]));
  const intake = byLabel.get('Intake desk');
  const evidence = byLabel.get('Evidence check');
  const dispatch = byLabel.get('Dispatch desk');
  assert.equal(model.nodes.filter(node => node.kind === 'group').length, 3);
  assert.equal(intake.style.background, '#add8e6');
  assert.equal(evidence.parent, intake.id);
  assert.equal(byLabel.get('Compare the receipt').parent, evidence.id);
  assert.equal(byLabel.get('Prepare the return').parent, dispatch.id);
  assert.equal(byLabel.get('Record the handoff').parent, intake.id);
  assert.deepEqual(model.edges.slice(1, 4).map(edge => [edge.from, edge.to]), [
    ['parcel', 'receipt'], ['receipt', 'dispatch'], ['dispatch', byLabel.get('Record the handoff').id],
  ]);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg } = await render(sample, { renderer, metadata: true });
    assert.deepEqual(extractDiagramMetadata(svg).model, model);
    assert.equal([...svg.matchAll(/data-container-shape="partition"/g)].length, 3);
  }
});

test('reopened scopes update their fill and named bars retain their first owner', () => {
  const model = parseText('partition Intake #Cyan {\n(*) --> ===ready===\n}\npartition Dispatch {\n===ready=== --> Inspect\n}\npartition Intake #Pink {\n--> Finish\n}\n--> (*)');
  const intake = model.nodes.find(node => node.label === 'Intake');
  assert.equal(intake.style.background, '#ffc0cb');
  assert.equal(model.nodes.find(node => node.kind === 'synchronization').parent, intake.id);
  assert.equal(model.nodes.find(node => node.label === 'Finish').parent, intake.id);
  assert.equal(compileText('partition Intake {\nif ready then\n--> Act\nendif\n}').sourceActivityDialect, 'legacy');
  assert.equal(compileText('partition Intake {\n}').sourceActivityDialect, 'modern');
});

test('classic scopes report the physical nested opener and background color', () => {
  const open = compileText('partition Intake {\n!include review.ink', {
    include: createMemoryIncludeResolver({ 'review.ink': '  partition Inner {\n(*) --> Inspect' }),
  });
  assert.equal(open.ok, false);
  assert.deepEqual(open.diagnostics.map(x => [x.code, x.location.file, x.location.line, x.location.column]),
    [['text-syntax', 'review.ink', 1, 3]]);
  const color = compileText('partition Intake #NotAColor {\n(*) --> Inspect\n}');
  assert.equal(color.ok, false);
  assert.deepEqual(color.diagnostics.map(x => [x.code, x.location.column]), [['text-unsupported', 18]]);
});
