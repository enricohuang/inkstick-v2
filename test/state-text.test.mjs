import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseText, render } from '@inkstick/core';

const graph = await readFile(new URL('../examples/state.ink', import.meta.url), 'utf8');

test('compact State syntax scopes boundary vertices separately', async () => {
  const model = parseText(graph);
  assert.equal(model.type, 'state');
  assert.deepEqual(model.nodes.slice(0, 2).map(node => node.id), ['Pickup', 'Open']);
  const boundaries = model.nodes.filter(node => ['initial', 'final'].includes(node.kind));
  assert.deepEqual(boundaries.map(({ id, kind, parent }) => [id, kind, parent]), [
    ['_text_initial_1', 'initial', undefined], ['_text_initial_2', 'initial', 'Pickup'],
    ['_text_final_3', 'final', 'Pickup'], ['_text_final_4', 'final', undefined],
  ]);
  assert.equal(model.nodes.find(node => node.id === 'Open').label, 'Door open');
  assert.match((await render(model)).svg, /entry \/ secure door/);
});

test('State actions remain body captions and transition criteria are separate fields', () => {
  const model = parseText(graph);
  const opened = model.edges.find(edge => edge.from === 'Check');
  assert.deepEqual([opened.trigger, opened.guard, opened.effect], ['scan', 'code active', 'unlock']);
  assert.deepEqual(model.nodes.find(node => node.id === 'Locked').body, ['entry / secure door']);
});

test('reversed State arrows assign boundary type from the semantic endpoint', () => {
  const model = parseText('[*] <-- Complete\n[*] --> Complete');
  assert.deepEqual(model.nodes.map(node => node.kind), ['final', 'state', 'initial']);
  assert.deepEqual(model.edges.map(edge => [edge.from, edge.to, edge.layout.direction]), [
    ['Complete', '_text_final_1', 'up'], ['_text_initial_2', 'Complete', 'down'],
  ]);
});

test('several transitions share the same initial and final vertex in a scope', () => {
  const model = parseText('state Work {\n[*] -> Scan\n[*] -> Check\nScan -> [*]\nCheck -> [*]\n}');
  assert.equal(model.nodes.filter(node => node.kind === 'initial').length, 1);
  assert.equal(model.nodes.filter(node => node.kind === 'final').length, 1);
  assert.equal(model.edges[0].from, model.edges[1].from);
  assert.equal(model.edges[2].to, model.edges[3].to);
});

test('single guard or effect captions lower without inventing a trigger', () => {
  const model = parseText('state Waiting\nWaiting -> Ready : [code valid]\nReady -> Complete : / log entry');
  assert.deepEqual(model.edges.map(({ trigger, guard, effect }) => [trigger, guard, effect]), [
    [undefined, 'code valid', undefined], [undefined, undefined, 'log entry'],
  ]);
});

test('State endpoint locations follow source tokens even when the edge is reversed', () => {
  const result = compileText('state Waiting\nWaiting <-- Ready : resume');
  assert.ok(result.ok);
  assert.deepEqual(result.sourceMap['edges.0.from'], { line: 2, column: 13 });
  assert.deepEqual(result.sourceMap['edges.0.to'], { line: 2, column: 1 });
});
