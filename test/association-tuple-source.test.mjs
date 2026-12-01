import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseText, render, rendererNames } from '@inkstick/core';

const source = await readFile(new URL('../examples/association-tuple-source.ink', import.meta.url), 'utf8');

test('compact Class tuples bind the preceding relationship in its written direction', async () => {
  const compilation = compileText(source);
  assert.equal(compilation.ok, true);
  const model = parseText(source);
  assert.equal(model.nodes.find(node => node.id === 'Inspection').kind, 'association-class');
  assert.equal(model.edges.length, 1);
  const [edge] = model.edges;
  assert.deepEqual([edge.from, edge.to, edge.associationClass], ['Reader', 'Parcel', 'Inspection']);
  assert.deepEqual(edge.associationAttachment, { node: 'Inspection', label: 'intake record' });
  assert.equal(compilation.sourceMap['edges.0.associationAttachment.node'].line, 6);
  assert.equal(compilation.sourceMap['edges.0.associationAttachment.label'].column, 34);
  for (const renderer of rendererNames) {
    const { svg } = await render(source, { renderer });
    assert.match(svg, /data-association-class="Inspection"/);
    assert.match(svg, />intake record<\/text>/);
  }
});

test('an Object tuple synthesizes a link and applies its own solid shaft', () => {
  const objectSource = 'object Sender\nobject Receiver\nobject Receipt\n(Sender, Receiver) -- Receipt : proof';
  const model = parseText(objectSource);
  assert.equal(model.type, 'object');
  assert.deepEqual(model.edges, [{ from: 'Sender', to: 'Receiver', kind: 'link',
    associationAttachment: { node: 'Receipt', label: 'proof', style: { line: 'solid' } } }]);
});

test('the latest parallel relationship and previously referenced quoted names are retained', () => {
  const input = 'class "Gate, west"\nclass Reader\n"Gate, west" -- Reader : first\nReader -- "Gate, west" : latest\n("Gate, west", Reader) .. Receipt';
  const model = parseText(input);
  assert.equal(model.edges[0].associationClass, undefined);
  assert.equal(model.edges[1].associationClass, 'Receipt');
  assert.equal(model.edges[1].from, 'Reader');
});

test('forward tuple endpoints have a located refusal and Description labels still accept commas', () => {
  const invalid = compileText('class Sender\n(Sender, Receiver) .. Receipt\nclass Receiver');
  assert.equal(invalid.ok, false);
  assert.equal(invalid.diagnostics[0].location.line, 2);
  assert.equal(invalid.diagnostics[0].location.column, 10);
  assert.match(invalid.diagnostics[0].hint, /before the tuple/);
  const useCase = parseText('actor Inspector\nInspector --> (Gate, Seal) : inspect');
  assert.equal(useCase.type, 'use-case');
  assert.equal(useCase.nodes[1].label, 'Gate, Seal');
});
