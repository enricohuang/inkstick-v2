import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, createMemoryIncludeResolver, extractDiagramMetadata, parseText, render } from '@inkstick/core';

const example = await readFile(new URL('../examples/source-workflow-termination.ink', import.meta.url), 'utf8');

test('detaching one split arm preserves only the continuing paths through the join', async () => {
  const model = parseText(example);
  const stopped = model.nodes.find(node => node.label === 'Flag the damaged parcel');
  const continuing = model.nodes.find(node => node.label === 'Release the intact parcel');
  const join = model.nodes.find(node => node.kind === 'split-merge');
  assert.ok(model.edges.some(edge => edge.to === stopped.id));
  assert.ok(model.edges.every(edge => edge.from !== stopped.id));
  assert.deepEqual(model.edges.filter(edge => edge.to === join.id).map(edge => edge.from), [continuing.id]);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg } = await render(example, { renderer, metadata: true });
    assert.deepEqual(extractDiagramMetadata(svg).model, model);
  }
});

test('a killed loop arm and all-killed split produce no synthetic continuing edge', () => {
  const repeat = parseText('start\nrepeat\n:Work;\nkill\nrepeat while (Again?)\nstop');
  const work = repeat.nodes.find(node => node.label === 'Work');
  assert.ok(repeat.edges.every(edge => edge.from !== work.id));
  const split = parseText('start\nsplit\n:First;\nkill\nsplit again\n:Second;\ndetach\nend split');
  assert.ok(split.nodes.every(node => node.kind !== 'split-merge'));
});

test('termination diagnostics identify the source command and omitted arrow', () => {
  const bad = compileText('start\n!include stop.ink', {
    sourceName: 'intake.ink', include: createMemoryIncludeResolver({ 'stop.ink': '  detach' }),
  });
  assert.equal(bad.ok, false);
  assert.equal(bad.diagnostics[0].code, 'text-syntax');
  assert.deepEqual(bad.diagnostics[0].location, {
    line: 1, column: 3, file: 'stop.ink', expansionTrace: [{ line: 2, column: 1, file: 'intake.ink' }],
  });
  const ignored = compileText('start\n:Work;\n-[#red]-> unused;\nkill');
  assert.ok(ignored.ok);
  assert.equal(ignored.input.edges[0].style, undefined);
  assert.deepEqual(ignored.diagnostics.map(diagnostic => [diagnostic.code, diagnostic.location]), [
    ['text-arrow-noop', { line: 3, column: 1 }],
  ]);
});
