import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, compileTextAsync, createMemoryIncludeResolver, render, validate } from '@inkstick/core';

test('mixed source retains the structural and State types and literal drawing captions', async () => {
  const source = await readFile(new URL('../examples/source-mixed-structural-view.ink', import.meta.url), 'utf8');
  const result = compileText(source);
  assert.equal(result.ok, true);
  assert.equal(result.input.type, 'class');
  assert.equal(result.input.mixedView, true);
  assert.deepEqual(result.sourceMap.mixedView, { line: 2, column: 1 });
  assert.deepEqual(result.input.nodes.map(({ id, kind }) => [id, kind]), [
    ['Manifest', 'class'], ['Gateway', 'component'], ['Ready', 'state'], ['Courier', 'actor'],
  ]);
  assert.deepEqual(result.input.nodes[2].body, ['Hold until sealed']);
  assert.deepEqual(result.input.edges.map(({ from, to, kind, label, guard }) => [from, to, kind, label, guard]), [
    ['Manifest', 'Gateway', 'realization', undefined, undefined],
    ['Ready', 'Gateway', 'view-connection', 'seal [parcel] / record number', undefined],
    ['Courier', 'Ready', 'view-connection', 'checks status', undefined],
  ]);
  assert.equal(validate(result.input).ok, true);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout } = await render(result.input, { renderer });
    assert.deepEqual(layout.edges.map(({ edge }) => edge), result.input.edges);
  }
});

test('physical directives apply across nested source and reject composite State bodies', async () => {
  const include = createMemoryIncludeResolver({ 'mix.iuml': '\n  allow_mixing' });
  const included = await compileTextAsync('package Transit {\n!include mix.iuml\n  state Ready\n  component Gateway\n}', { include });
  assert.equal(included.ok, true);
  const at = included.sourceMap.mixedView;
  assert.deepEqual([at.file, at.line, at.column], ['mix.iuml', 2, 3]);
  assert.equal(included.input.nodes[1].parent, 'Transit');
  assert.equal(included.input.nodes[2].parent, 'Transit');
  const error = compileText('allowmixing\nclass Parcel\nstate Ready {}');
  assert.equal(error.ok, false);
  assert.deepEqual(error.diagnostics[0].location, { line: 3, column: 13 });
  assert.equal(error.diagnostics[0].code, 'text-syntax');
  assert.deepEqual(error.sourceMap.mixedView, { line: 1, column: 1 });
  const literal = compileText('class Parcel\nnote right of Parcel\nallowmixing\nend note');
  assert.equal(literal.input.mixedView, undefined);
  assert.equal(literal.input.nodes[1].label, 'allowmixing');
  assert.equal(compileText('class Parcel\nstate Ready').ok, false);
});
