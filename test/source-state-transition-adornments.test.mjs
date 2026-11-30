import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, render } from '@inkstick/core';

test('compact markings decorate the State transitions without changing their logical ends', async () => {
  const source = await readFile(new URL('../examples/source-state-transition-adornments.ink', import.meta.url), 'utf8');
  const result = compileText(source);
  assert.equal(result.ok, true);
  assert.deepEqual(result.input.edges.map(({ from, to, kind, sourceDecoration, targetDecoration, trigger }) =>
    [from, to, kind, sourceDecoration, targetDecoration, trigger]), [
    ['Intake', 'Checking', 'transition', 'circled-cross', undefined, 'triage'],
    ['Checking', 'Ready', 'transition', undefined, 'circle', 'confirm'],
    ['Intake', 'Ready', 'transition', 'circled-cross', 'circle', 'fast path'],
  ]);
  assert.deepEqual(result.sourceMap['edges.0.sourceDecoration'], { line: 5, column: 8 });
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg } = await render(result.input, { renderer });
    assert.equal([...svg.matchAll(/data-source-decoration="circled-cross"/g)].length, 2);
    assert.equal([...svg.matchAll(/data-target-decoration="circle"/g)].length, 2);
  }
});

test('State arrow paint and direction remain measured and a target alias can begin with o', () => {
  const painted = compileText('state Intake\nIntake x-left[#green,dashed]->o Open : accept [valid] / seal');
  assert.equal(painted.ok, true);
  const [edge] = painted.input.edges;
  assert.deepEqual(edge.layout, { direction: 'left' });
  assert.deepEqual(edge.style, { color: '#008000', line: 'dashed' });
  assert.deepEqual([edge.from, edge.to, edge.targetDecoration, edge.trigger, edge.guard, edge.effect],
    ['Intake', 'Open', 'circle', 'accept', 'valid', 'seal']);
  const named = compileText('state Intake\nIntake x->oReady\noReady ->o');
  assert.deepEqual(named.input.edges.map(({ from, to, sourceDecoration, targetDecoration }) =>
    [from, to, sourceDecoration, targetDecoration]), [
    ['Intake', 'oReady', 'circled-cross', undefined],
    ['oReady', 'o', undefined, undefined],
  ]);
});
