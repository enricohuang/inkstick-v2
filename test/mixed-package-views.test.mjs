import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, exportXmi, render, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/mixed-package-views.ink', import.meta.url), 'utf8');

test('mixed package view arrows keep written glyphs, literal roles and independent dependencies', () => {
  const result = compileText(example);
  assert.ok(result.ok);
  const [stored, shared, dependency] = result.input.edges;
  assert.deepEqual([stored.from, stored.to, stored.kind, stored.sourceRole, stored.targetRole],
    ['Batch', 'Archive', 'view-connection', '7..2', 'queue']);
  assert.deepEqual(stored.endNotation, { target: 'composition' });
  assert.deepEqual([shared.from, shared.to, shared.kind], ['Review', 'Archive', 'view-connection']);
  assert.deepEqual(shared.endNotation, { source: 'generalization' });
  assert.deepEqual([dependency.from, dependency.to, dependency.kind], ['Batch', 'Archive', 'dependency']);
  const packet = exportXmi(result.input);
  assert.equal(packet.relationshipCount, 0);
  assert.deepEqual(packet.model.edges, result.input.edges);
});

test('a later Package declaration resolves the written ends and their origins', () => {
  const result = compileText('class Record\nRecord "left" <-- "right" Vault\npackage Vault {}');
  assert.ok(result.ok);
  const edge = result.input.edges[0];
  assert.deepEqual([edge.from, edge.to, edge.kind, edge.navigation, edge.sourceRole, edge.targetRole],
    ['Record', 'Vault', 'view-connection', 'source', 'left', 'right']);
  assert.deepEqual(result.sourceMap['edges.0.from'], { line: 2, column: 1 });
  assert.deepEqual(result.sourceMap['edges.0.kind'], { line: 2, column: 15 });
  assert.deepEqual(result.sourceMap['edges.0.to'], { line: 2, column: 27 });
  assert.deepEqual(result.sourceMap['edges.0.navigation'], result.sourceMap['edges.0.kind']);
});

test('Instance introductions and explicit Component dependencies retain their own types', () => {
  const instance = compileText('object Parcel\npackage Vault {}\nParcel --( Vault');
  assert.ok(instance.ok);
  assert.deepEqual(instance.input.nodes.map(node => [node.id, node.kind]), [['Parcel', 'object'], ['Vault', 'package']]);
  assert.equal(instance.input.edges[0].kind, 'view-connection');
  assert.deepEqual(instance.input.edges[0].interfaces, { target: 'required' });
  const component = compileText('diagram component\ncomponent Dispatch\npackage Vault {}\nDispatch -- Vault\nDispatch --> Vault');
  assert.ok(component.ok);
  assert.deepEqual(component.input.edges.map(edge => [edge.kind, edge.style?.line]), [
    ['view-connection', undefined], ['dependency', 'solid'],
  ]);
});

for (const renderer of rendererNames) {
  test(`${renderer} draws a Package terminal without reversing either mixed view`, async () => {
    const result = await render(example, { renderer });
    assert.match(result.svg, /data-kind="view-connection" data-source-marker="none" data-target-marker="diamond-filled"/);
    assert.match(result.svg, /data-kind="view-connection" data-source-marker="triangle" data-target-marker="none"/);
  });
}
