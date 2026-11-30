import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, render } from '@inkstick/core';

test('compact History markers keep their owner and semantic transition direction', async () => {
  const source = await readFile(new URL('../examples/source-state-history-endpoints.ink', import.meta.url), 'utf8');
  const result = compileText(source);
  assert.equal(result.ok, true);
  const { nodes, edges } = result.input;
  const shallow = nodes.find(node => node.kind === 'history');
  const deep = nodes.find(node => node.kind === 'deep-history');
  assert.deepEqual([shallow.id, deep.id], ['_text_history_1', '_text_deep-history_2']);
  assert.deepEqual([shallow.parent, deep.parent], ['Intake', 'Intake']);
  assert.deepEqual(edges.map(edge => [edge.from, edge.to, edge.kind, edge.trigger]), [
    [shallow.id, 'Queued', 'transition', 'resume intake'],
    [deep.id, 'Reviewing', 'transition', 'resume review'],
    ['Queued', 'Reviewing', 'transition', 'accept'],
  ]);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg } = await render(result.input, { renderer });
    assert.ok(svg.includes('data-node="' + deep.id + '" data-kind="deep-history"'));
    assert.ok(svg.includes('data-node="' + shallow.id + '" data-kind="history"'));
  }
});

test('named and anonymous History use each completed scope independently', () => {
  const result = compileText([
    'state Station {',
    '  [H] <-- Arrive : inspect',
    '  [H] --> Ready',
    '  state Saved <<history>>',
    ' }',
    ' state Review {',
    '  [h] --> Recheck',
    '}',
  ].join('\n'));
  assert.equal(result.ok, true);
  const histories = result.input.nodes.filter(node => node.kind === 'history');
  assert.equal(histories.length, 2);
  const named = histories.find(node => node.id === 'Saved');
  const anonymous = histories.find(node => node !== named);
  assert.notEqual(named.parent, anonymous.parent);
  assert.deepEqual(result.input.edges.map(edge => [edge.from, edge.to]), [
    ['Arrive', 'Saved'], ['Saved', 'Ready'], [anonymous.id, 'Recheck'],
  ]);
  assert.deepEqual(result.sourceMap['edges.0.to'], { line: 2, column: 3 });
});
