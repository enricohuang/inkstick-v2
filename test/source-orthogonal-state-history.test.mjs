import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, exportScxml, render, validate } from '@inkstick/core';

test('qualified source History keeps the concurrent State as semantic source or target', async () => {
  const source = await readFile(new URL('../examples/source-orthogonal-state-history.ink', import.meta.url), 'utf8');
  const result = compileText(source);
  assert.equal(result.ok, true);
  assert.deepEqual(result.input.edges.slice(2).map(({ from, to, targetHistory }) => [from, to, targetHistory]), [
    ['Paused', 'Preparing', 'deep'], ['Paused', 'Preparing', 'shallow'],
  ]);
  assert.deepEqual(result.sourceMap['edges.2.targetHistory'], { line: 12, column: 21 });
  assert.deepEqual(result.sourceMap['edges.3.targetHistory'], { line: 13, column: 10 });
  assert.equal(result.input.nodes.filter(n => n.kind === 'history' || n.kind === 'deep-history').length, 0);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout } = await render(result.input, { renderer });
    assert.equal(layout.nodes.filter(({ node }) => ['history', 'deep-history'].includes(node.kind)).length, 2);
    assert.equal(layout.separators.length, 1);
  }
});

test('bare Region history and a concurrent State selector remain separate in compiled source', () => {
  const source = [
    'state Preparing {',
    '  [H] --> Waiting',
    '  ||',
    '  [H*] --> Working',
    '}',
    'Idle <-- Preparing[H]',
  ].join('\n');
  const model = validate(source).diagram;
  assert.equal(model.edges[2].from, 'Preparing');
  assert.equal(model.edges[2].sourceHistory, 'shallow');
  const vertices = model.nodes.filter(node => ['history', 'deep-history'].includes(node.kind));
  assert.notEqual(vertices[0].parent, vertices[1].parent);
  const scxml = exportScxml(source);
  const warning = scxml.diagnostics.find(row => row.code === 'scxml-composite-history');
  assert.deepEqual([warning.location.line, warning.location.column], [6, 19]);
  assert.match(scxml.xml, /sourceHistory&quot;:&quot;shallow/);
});
