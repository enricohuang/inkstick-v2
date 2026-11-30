import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { extractDiagramMetadata, parseModel, render } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/workflow-shaft-note.json', import.meta.url)));
const noteEdges = svg => [...svg.matchAll(/data-note-edge="([^"]+)"/g)].map(match => match[1]);

test('a Comment follows the measured route built from its stable workflow edge ID', async () => {
  const { flowJumps, ...ordinary } = example;
  const modes = [
    example,
    { ...example, flowJumps: [{ from: 'take', to: 'filePosition', edge: 'archive' }] },
    { ...ordinary, flowAnchors: [{ id: 'filePosition', after: ['take'], before: 'record' }] },
  ];
  for (const input of modes) for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg, layout } = await render(input, { renderer, metadata: true });
    assert.deepEqual(noteEdges(svg), ['archive']);
    const [tether] = layout.noteLinks;
    assert.equal(layout.edges[tether.edgeIndex].edge.id, 'archive');
    assert.notEqual(tether.edgeIndex, 0);
    assert.equal(tether.note, 'hint');
    assert.ok(tether.points.length >= 2 && tether.points.every(({ x, y }) => Number.isFinite(x) && Number.isFinite(y)));
    assert.deepEqual(extractDiagramMetadata(svg).model, parseModel(input));
  }
});

test('hiding the real source also hides the correct relationship tether', async () => {
  const input = { ...example, viewRules: [{ action: 'hide', selector: { kind: 'id', value: 'take' } }] };
  const { svg, layout } = await render(input);
  assert.deepEqual(noteEdges(svg), []);
  assert.equal(layout.noteLinks.length, 1);
  assert.ok(layout.nodes.some(node => node.node.id === 'hint'));
  assert.equal(svg.includes('data-node="hint"'), false);
});
