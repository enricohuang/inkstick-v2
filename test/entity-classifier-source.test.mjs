import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, exportXmi, render, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/entity-classifier-source.ink', import.meta.url), 'utf8');

test('Entity source carries Class members, scoped source identity and a derived spot', () => {
  const result = compileText(example);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'class');
  const [, receipt] = result.input.nodes;
  assert.equal(receipt.kind, 'class');
  assert.equal(receipt.classifierNotation, 'entity');
  assert.deepEqual(receipt.qualifiedName, ['Ledger', 'Receipt']);
  assert.deepEqual(receipt.attributes.map(member => member.name), ['reference']);
  assert.deepEqual(receipt.operations.map(member => member.name), ['validate']);
  assert.deepEqual(result.sourceMap['nodes.1.label'], { line: 3, column: 10 });
  const xmi = exportXmi(result.input);
  assert.match(xmi.xml, /<UML:Class\b[^>]+name="Filed receipt"/);
});

test('the first Entity classifier identity governs redeclaration', () => {
  const reopened = compileText('entity Receipt {\n + first: Boolean\n}\nentity Receipt {\n + second: Boolean\n}');
  assert.ok(reopened.ok, JSON.stringify(reopened.diagnostics));
  assert.deepEqual(reopened.input.nodes[0].attributes.map(value => value.name), ['first', 'second']);
  assert.deepEqual(reopened.sourceMap['nodes.0.classifierNotation'], { line: 4, column: 1 });
  const changed = compileText('Receipt --> Archive\nentity Receipt {\n}\nclass Archive');
  assert.equal(changed.ok, false);
  assert.match(changed.diagnostics[0].message, /earlier classifier identity/);
  assert.deepEqual(changed.diagnostics[0].location, { line: 2, column: 8 });
});

test('Sequence and Description use their own Entity views', () => {
  const participant = compileText('entity Receipt');
  assert.ok(participant.ok);
  assert.equal(participant.input.type, 'sequence');
  assert.equal(participant.input.participants[0].kind, 'entity');
  const stencil = compileText('entity Receipt\nfile Record\nReceipt --> Record');
  assert.ok(stencil.ok);
  assert.equal(stencil.input.type, 'deployment');
  assert.equal(stencil.input.nodes[0].descriptionShape, 'entity');
  assert.equal(stencil.input.edges[0].kind, 'view-connection');
});

for (const renderer of rendererNames) {
  test(`${renderer} draws the Entity spot beside the measured Class heading`, async () => {
    const { svg } = await render(example, { renderer });
    assert.ok(svg.includes('data-classifier-spot="Receipt" data-spot-label="E"'));
    assert.ok(svg.includes('Filed receipt'));
    assert.ok(svg.includes('validate()'));
  });
}
