import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, exportXmi, render, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/storage-description-source.ink', import.meta.url), 'utf8');

test('Storage source preserves the nested visual scopes and typed Package', () => {
  const result = compileText(example);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'deployment');
  assert.deepEqual(result.input.nodes.map(({ id, kind, parent, descriptionShape }) =>
    [id, kind, parent, descriptionShape]), [
    ['Vault', 'group', undefined, 'storage'], ['Drawer', 'group', 'Vault', 'storage'],
    ['Receipt', 'group', 'Drawer', 'file'], ['Archive', 'package', undefined, 'package'],
  ]);
  assert.deepEqual(result.input.nodes[2].qualifiedName, ['Vault', 'Drawer', 'Receipt']);
  assert.deepEqual(result.sourceMap['nodes.1.label'], { line: 3, column: 11 });
  assert.equal(result.input.edges[0].kind, 'view-connection');
  assert.equal(exportXmi(result.input).packageCount, 1);
});

test('Storage distinguishes Class scopes from explicitly selected State drawing links', () => {
  const scope = compileText('class Ledger\nstorage Vault {\n}');
  assert.ok(scope.ok);
  assert.equal(scope.input.nodes[1].descriptionShape, 'storage');
  assert.equal(scope.input.nodes[1].container, true);
  const paired = compileText('diagram state\nstate Ready\nstorage Vault {\n}\nReady --> Vault : [Receipt]');
  assert.ok(paired.ok, JSON.stringify(paired.diagnostics));
  assert.deepEqual(paired.input.edges.map(({ kind, label, guard }) => [kind, label, guard]),
    [['view-connection', '[Receipt]', undefined]]);
});

for (const renderer of rendererNames) {
  test(`${renderer} renders the two nested ovals from the Storage declaration`, async () => {
    const { svg } = await render(example, { renderer });
    assert.equal((svg.match(/data-description-storage="true"/g) ?? []).length, 2);
    assert.match(svg, /Signed receipt/);
  });
}
