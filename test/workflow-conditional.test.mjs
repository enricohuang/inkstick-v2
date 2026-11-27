import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseText, render } from '@inkstick/core';

const fixture = await readFile(new URL('../examples/activity-conditional.ink', import.meta.url), 'utf8');

test('Activity if and else edges join at a distinct Merge node', () => {
  const model = parseText(fixture);
  const [, decision, yes, no, merge, after] = model.nodes;
  assert.equal(decision.style.conditionStyle, 'inside');
  assert.equal(merge.kind, 'merge');
  assert.deepEqual(model.edges.slice(1, 6).map(edge => [edge.from, edge.to, edge.guard, edge.guardDisplay]), [
    [decision.id, yes.id, 'yes', 'plain'], [decision.id, no.id, 'no', 'plain'],
    [yes.id, merge.id, undefined, undefined], [no.id, merge.id, undefined, undefined],
    [merge.id, after.id, undefined, undefined],
  ]);
});

test('a missing else creates a silent bypass of the conditional branch', () => {
  const model = parseText('if (Ready?) then\n:Record readiness;\nendif\n:Continue;');
  const [predicate, action, merge] = model.nodes;
  assert.deepEqual(model.edges.filter(edge => edge.from === predicate.id).map(edge => [edge.to, edge.guard, edge.guardDisplay]), [
    [action.id, 'true', 'hidden'], [merge.id, 'false', 'hidden'],
  ]);
});

test('terminated branches contribute no control flow to the continuation', () => {
  const model = parseText('if (Ready?) then\nstop\nelse\nend\nendif\n:Other task;');
  assert.deepEqual(model.nodes.map(node => node.kind), ['decision', 'final', 'flow-final', 'action']);
  assert.equal(model.edges.length, 2);
});

test('a nested conditional returns its live branches to the enclosing branch', () => {
  const model = parseText('start\nif (Scan?) then (yes)\nif (Matches?) then (found)\n:Release;\nendif\nelse (no)\n:Manual entry;\nendif\nstop');
  const merges = model.nodes.filter(node => node.kind === 'merge');
  assert.equal(merges.length, 2);
  assert.ok(model.edges.some(edge => edge.from === merges[0].id && edge.to === merges[1].id));
  assert.ok(model.edges.some(edge => edge.guard === 'found' && edge.from === '_text_decision_3'));
});

test('unfinished conditionals recover at EOF and preserve the opening token', () => {
  const result = compileText('start\n  if (Ready?) then\n    :Record;');
  assert.ok(result.ok);
  assert.equal(result.input.nodes.at(-1).kind, 'merge');
  assert.equal(result.diagnostics[0].code, 'text-implicit-close');
  assert.deepEqual(result.diagnostics[0].location, { line: 2, column: 3 });
});

test('malformed condition tokens point at the missing opening parenthesis', () => {
  const result = compileText('if ready then\n:Record;\nendif');
  assert.equal(result.ok, false);
  assert.deepEqual(result.diagnostics[0].expected, ['(']);
  assert.deepEqual(result.diagnostics[0].location, { line: 1, column: 4 });
});

test('Flowchart convergence stays a decision view and branch captions paint as written', async () => {
  const model = parseText('diagram flowchart\n' + fixture);
  assert.equal(model.nodes[4].kind, 'decision');
  assert.equal(model.nodes[4].label, '');
  const { layout, svg } = await render(model);
  const predicate = layout.nodes[1];
  assert.ok(predicate.width > layout.nodes[4].width);
  assert.match(svg, />yes<\/text>/);
  assert.match(svg, />no<\/text>/);
  assert.doesNotMatch(svg, /\[yes\]/);
});
