import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, render } from '@inkstick/core';

test('qualified History reuses its sequential vertex in both written directions', async () => {
  const source = await readFile(new URL('../examples/source-qualified-state-history.ink', import.meta.url), 'utf8');
  const compiled = compileText(source);
  assert.equal(compiled.ok, true);
  const { nodes, edges } = compiled.input;
  const shallow = nodes.find(node => node.kind === 'history');
  const deep = nodes.find(node => node.kind === 'deep-history');
  assert.deepEqual([shallow.parent, deep.parent], ['Intake', 'Intake']);
  assert.equal(edges[0].from, shallow.id);
  assert.deepEqual(edges.slice(2).map(edge => [edge.from, edge.to, edge.trigger]), [
    ['Suspended', shallow.id, 'resume'], [deep.id, 'Suspended', 'pause'],
  ]);
  assert.deepEqual(compiled.sourceMap['edges.2.to'], { line: 9, column: 15 });
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg } = await render(compiled.input, { renderer });
    assert.ok(svg.includes('data-node="' + deep.id + '" data-kind="deep-history"'));
    assert.ok(svg.includes('data-node="' + shallow.id + '" data-kind="history"'));
  }
});

test('qualified endpoint aliases select named History and preserve the authored owner location', () => {
  const result = compileText('state Machine {\n state Station {\n  state Resume <<history>>\n }\n}\nIdle <-- Machine.Station[H]');
  assert.equal(result.ok, true);
  assert.deepEqual(result.input.edges.map(edge => [edge.from, edge.to]), [['Resume', 'Idle']]);
  const where = result.sourceMap['edges.0.from'];
  assert.deepEqual([where.line, where.column], [6, 10]);
  const invalid = compileText('state Select <<choice>>\nWaiting --> Select[H]');
  assert.equal(invalid.ok, false);
  assert.deepEqual(invalid.diagnostics.map(row => [row.code, row.location.column]), [['text-syntax', 13]]);
});
