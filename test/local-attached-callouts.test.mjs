import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, render } from '@inkstick/core';

const specimen = JSON.parse(await readFile(new URL('../examples/local-note-callouts.json', import.meta.url)));
const byId = (layout, id) => layout.nodes.find(node => node.node.id === id);

test('a simple attached callout points directly while the owned port receives a routed tether', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg, layout } = await render(specimen, { renderer });
    const direct = byId(layout, 'Direct'), owner = byId(layout, 'Record');
    assert.equal(direct.notePointer.side, 'right');
    assert.equal(direct.notePointer.routed, undefined);
    assert.equal(direct.notePointer.tip.x, owner.x - 6);
    assert.equal(byId(layout, 'Routed').notePointer.routed, true);
    assert.equal(layout.edges.length, 1);
    assert.equal(layout.edges[0].edge.to, 'PortOwner.accept');
    assert.match(svg, /data-note-shape="callout" data-callout-target="PortOwner.accept"/);
  }
});

test('an attached callout keeps its actual target when another annotation is authored', async () => {
  const input = diagram('class').class('Owner').class('Elsewhere')
    .note('Callout', 'Actual attachment', { noteShape: 'callout', attachment: { of: 'Owner', position: 'top' } })
    .connect('Callout', 'Elsewhere', 'annotation').build();
  const { layout } = await render(input);
  const note = byId(layout, 'Callout');
  assert.equal(note.notePointer.of, 'Owner');
  assert.equal(note.notePointer.side, 'bottom');
  assert.deepEqual(layout.edges.map(({ edge, derived }) => [edge.from, edge.to, derived]),
    [['Callout', 'Elsewhere', undefined]]);
});
