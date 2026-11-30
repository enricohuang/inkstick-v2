import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, createMemoryIncludeResolver, extractDiagramMetadata, parseText, render } from '@inkstick/core';

const sample = await readFile(new URL('../examples/source-legacy-quoted-bodies.ink', import.meta.url), 'utf8');

test('physical quoted captions retain their lines and aliases in both renderers', async () => {
  const model = parseText(sample);
  const check = model.nodes.find(node => node.id === 'check');
  const signed = model.nodes.find(node => node.id === 'signed');
  assert.equal(check.label, 'Check the dispatch entry\n核对发运记录');
  assert.equal(signed.label, 'Are both copies signed?\n是否已签字？');
  assert.ok(model.edges.some(edge => edge.from === check.id && edge.to === signed.id));
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg } = await render(sample, { renderer, metadata: true });
    assert.deepEqual(extractDiagramMetadata(svg).model, model);
    assert.match(svg, /核对发运记录/);
  }
});

test('continued quote origins and aliases retain their physical include lines', () => {
  const input = '  (*) --> "Collect the file\n    核对清单" as review\n  review --> (*)';
  const result = compileText('!include steps.ink', {
    sourceName: 'review.ink',
    include: createMemoryIncludeResolver({ 'steps.ink': input }),
  });
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.nodes[1].label, 'Collect the file\n  核对清单');
  const origin = result.sourceMap['nodes.1.label.$display.1'];
  assert.deepEqual([origin.file, origin.line, origin.column], ['steps.ink', 2, 3]);
  assert.equal(origin.displayOrigins[2].location.column, 5);
  const alias = result.sourceMap['nodes.1.id'];
  assert.deepEqual([alias.file, alias.line, alias.column], ['steps.ink', 2, input.split('\n')[1].indexOf('review') + 1]);
});

test('quoted source declarations retain statement-looking rows and respect generated ID reservations', () => {
  const model = parseText('"Collect the file\nnote right\nCheck the seal" --> (*)');
  assert.equal(model.type, 'activity');
  assert.equal(model.nodes[0].label, 'Collect the file\nnote right\nCheck the seal');
  const reserved = parseText('(*) --> "One\nstep" as _legacy_1\n--> (*)');
  assert.deepEqual(reserved.nodes.map(node => node.id), ['_legacy_2', '_legacy_1', '_legacy_3']);
});

test('unclosed and escaped quotes report their physical delimiters', () => {
  const unclosed = compileText('@startuml\n  (*) --> "First\nSecond\n@enduml');
  assert.equal(unclosed.ok, false);
  assert.deepEqual(unclosed.diagnostics.map(d => [d.code, d.location.line, d.location.column]),
    [['text-syntax', 2, 11]]);
  const escape = String.raw`(*) --> "Test \"data\""`;
  const escaped = compileText(escape);
  assert.equal(escaped.ok, false);
  assert.equal(escaped.diagnostics[0].location.column, escape.indexOf('\\"') + 2);
});
