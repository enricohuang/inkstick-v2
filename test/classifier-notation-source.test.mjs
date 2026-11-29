import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, exportXmi, render, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/classifier-notation-source.ink', import.meta.url), 'utf8');

test('native annotation, protocol and record compile through the Class member reader', () => {
  const result = compileText(example);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'class');
  assert.deepEqual(result.input.nodes.map(({ id, kind, classifierNotation }) => [id, kind, classifierNotation]), [
    ['Rule', 'interface', 'annotation'], ['Reader', 'interface', 'protocol'],
    ['Receipt', 'class', 'record'], ['Register', 'class', undefined],
  ]);
  assert.deepEqual(result.input.nodes[1].operations.map(operation => operation.name), ['find']);
  assert.deepEqual(result.input.nodes[2].attributes.map(attribute => attribute.name), ['reference']);
  assert.deepEqual(result.sourceMap['nodes.1.classifierNotation'], { line: 5, column: 1 });
  const xmi = exportXmi(result.input);
  assert.equal(xmi.relationshipCount, 3);
  assert.match(xmi.xml, /<UML:Class\b[^>]+name="Archive reader"[^>]+isInterface="true"/);
});

test('compatible box declarations can update their role and retain the written origin', () => {
  const adopt = compileText('class Mark\nannotation Mark');
  assert.ok(adopt.ok, JSON.stringify(adopt.diagnostics));
  assert.equal(adopt.input.nodes[0].kind, 'interface');
  const clear = compileText('record Mark\nclass Mark');
  assert.ok(clear.ok, JSON.stringify(clear.diagnostics));
  assert.equal(clear.input.nodes[0].classifierNotation, undefined);
  assert.deepEqual(clear.sourceMap['nodes.0.classifierNotation'], { line: 1, column: 1 });
  const conflict = compileText('protocol Mark\ninterface Mark');
  assert.equal(conflict.ok, false);
  assert.deepEqual(conflict.diagnostics[0].location, { line: 2, column: 11 });
});

test('a notation keyword used as a Sequence alias keeps its participant role', () => {
  const result = compileText('participant Record <<(A,#eeeeee) verified>>\nRecord -> Clerk');
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'sequence');
  assert.deepEqual(result.input.participants.map(participant => participant.id), ['Record', 'Clerk']);
});

for (const renderer of rendererNames) {
  test(`${renderer} draws the source notation spots beside their labels`, async () => {
    const { svg } = await render(example, { renderer });
    assert.ok(svg.includes('data-classifier-spot="Reader" data-spot-label="P"'));
    assert.ok(svg.includes('data-classifier-spot="Receipt" data-spot-label="R"'));
    assert.ok(svg.includes('Archived receipt'));
  });
}
