import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, exportXmi, render, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/database-description-source.ink', import.meta.url), 'utf8');

test('a structural Database has a curved stencil and its own alias and scope', () => {
  const result = compileText(example);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'deployment');
  assert.deepEqual(result.input.nodes.map(({ id, kind, parent, descriptionShape }) =>
    [id, kind, parent, descriptionShape]), [
    ['Receipts', 'group', undefined, 'folder'], ['Audit', 'group', 'Receipts', 'database'],
    ['Batch', 'artifact', undefined, 'artifact'],
  ]);
  assert.deepEqual(result.input.nodes[1].qualifiedName, ['Receipts', 'Audit']);
  assert.deepEqual(result.sourceMap['nodes.1.label'], { line: 3, column: 12 });
  assert.deepEqual(result.sourceMap['nodes.1.descriptionShape'], { line: 3, column: 3 });
  assert.equal(result.input.edges[0].kind, 'view-connection');
  assert.equal(exportXmi(result.input).relationshipCount, 0);
});

test('Database keeps the conversation reader when paired with Queue participants', () => {
  const result = compileText('database "Audit archive" as Audit\nqueue Batch\nBatch --> Audit');
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'sequence');
  assert.deepEqual(result.input.participants.map(({ id, kind }) => [id, kind]),
    [['Audit', 'database'], ['Batch', 'queue']]);
});

test('folded braces and neighboring shapes select structural Database declarations', () => {
  const nested = compileText('folder Receipts {\n  database Audit\n}');
  assert.ok(nested.ok, JSON.stringify(nested.diagnostics));
  assert.equal(nested.input.type, 'deployment');
  assert.equal(nested.input.nodes[1].descriptionShape, 'database');
  const stencil = compileText('database Audit {\n}');
  assert.ok(stencil.ok);
  assert.equal(stencil.input.type, 'class');
  assert.equal(stencil.input.nodes[0].descriptionShape, 'database');
  assert.equal(stencil.input.nodes[0].container, true);
  const flowchart = compileText('diagram flowchart\n  database Audit');
  assert.equal(flowchart.ok, false);
  assert.equal(flowchart.diagnostics[0].code, 'text-syntax');
  assert.deepEqual(flowchart.diagnostics[0].location, { line: 2, column: 3 });
});

for (const renderer of rendererNames) {
  test(`${renderer} draws the Database and its folder scope from source`, async () => {
    const { svg } = await render(example, { renderer });
    assert.match(svg, /data-database-cap="true"/);
    assert.match(svg, /data-description-fold="folder"/);
    assert.match(svg, /Audit archive/);
  });
}
