import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, extractDiagramMetadata, render } from '@inkstick/core';

const fixture = await readFile(new URL('../examples/source-layout-groups.ink', import.meta.url), 'utf8');

test('nested together blocks keep lexical membership and canonical Package ownership', async () => {
  const result = compileText(fixture);
  assert.equal(result.ok, true);
  const [outer, inner] = result.input.layoutGroups;
  assert.deepEqual(outer.members, ['Storage','Cache','Store','Archive']);
  assert.deepEqual(inner.members, ['Cache','Store']);
  assert.deepEqual(result.sourceMap['layoutGroups.1'], { line: 6, column: 5 });
  assert.deepEqual(result.sourceMap['layoutGroups.1.members.0'], { line: 7, column: 7 });
  const { svg } = await render(result.input, { metadata: true });
  const model = extractDiagramMetadata(svg).model;
  assert.deepEqual(model.layoutGroups, result.input.layoutGroups);
  assert.equal(model.nodes.find(node => node.id === 'Cache').parent, 'Storage');
  assert.equal(model.nodes.find(node => node.id === 'Archive').parent, undefined);
});

test('inferred references join together, and malformed and unsupported uses keep their locations', () => {
  const result = compileText('class A\ntogether {\n  A --> B\n  class A');
  assert.equal(result.ok, true);
  assert.deepEqual(result.input.layoutGroups, [{ members: ['B','A'] }]);
  assert.deepEqual(result.sourceMap['layoutGroups.0.members.0'], { line: 3, column: 9 });
  assert.deepEqual(result.sourceMap['layoutGroups.0.members.1'], { line: 4, column: 9 });
  assert.deepEqual(result.diagnostics[0].location, { line: 2, column: 1 });
  assert.equal(result.diagnostics[0].code, 'text-implicit-close');
  for (const [source, code] of [
    ['class A\ntogether named {\n}', 'text-syntax'],
    ['state A\ntogether {\n}', 'text-unsupported'],
  ]) {
    const invalid = compileText(source);
    assert.equal(invalid.ok, false);
    assert.equal(invalid.diagnostics[0].code, code);
    assert.deepEqual(invalid.diagnostics[0].location, { line: 2, column: 1 });
  }
});
