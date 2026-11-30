import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, createMemoryIncludeResolver, extractDiagramMetadata, parseText, render } from '@inkstick/core';

const sample = await readFile(new URL('../examples/source-legacy-notes.ink', import.meta.url), 'utf8');

test('classic notes attach to shared initial, action and final vertices without changing the flow', async () => {
  const model = parseText(sample);
  const [initial, inspect, record, final] = model.nodes.filter(node => node.kind !== 'note');
  const notes = model.nodes.filter(node => node.kind === 'note');
  assert.deepEqual(notes.map(note => note.attachment), [
    { of: initial.id, position: 'left', floating: false },
    { of: inspect.id, position: 'right', floating: false },
    { of: final.id, position: 'bottom', floating: false },
  ]);
  assert.deepEqual(model.edges.map(edge => [edge.from, edge.to]), [
    [initial.id, inspect.id], [inspect.id, record.id], [record.id, final.id],
  ]);
  assert.equal(notes[1].label, 'Read the tracking label\nCompare the original receipt');
  assert.equal(notes[1].style.background, '#add8e6');
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg } = await render(sample, { renderer, metadata: true });
    assert.deepEqual(extractDiagramMetadata(svg).model, model);
    assert.match(svg, /Compare the original receipt/);
  }
});

test('a classic top note keeps its lexical owner and its physical body origin', () => {
  const source = 'partition Inspection {\n(*) --> "Check the seal" as inspect\n!include review.ink\n}\n--> (*)';
  const result = compileText(source, {
    sourceName: 'inspection.ink',
    include: createMemoryIncludeResolver({ 'review.ink': '  note top #LightBlue\n    Keep \\l literal\n  endnote' }),
  });
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  const index = result.input.nodes.findIndex(node => node.kind === 'note');
  const note = result.input.nodes[index];
  assert.equal(note.attachment.position, 'top');
  assert.equal(note.parent, result.input.nodes[0].id);
  assert.equal(note.label, 'Keep \\l literal');
  const { file, line, column } = result.sourceMap[`nodes.${index}.label.$display.0`];
  assert.deepEqual([file, line, column], ['review.ink', 2, 5]);
});

test('classic note errors stay located and apparent markers in other note bodies remain literal', () => {
  const missing = compileText('@startuml\n(*) --> A\n  note right\nReceipt\n@enduml');
  assert.equal(missing.ok, false);
  assert.deepEqual(missing.diagnostics.map(d => [d.code, d.location.line, d.location.column]), [['text-syntax', 3, 3]]);
  const unsupported = compileText('(*) --> A\n  note across: Receipt');
  assert.equal(unsupported.diagnostics[0].code, 'text-unsupported');
  assert.equal(parseText('Alice -> Bob: prepare\nnote left\n(*) --> Example\nendnote\nBob -> Alice: ready').type, 'sequence');
});
