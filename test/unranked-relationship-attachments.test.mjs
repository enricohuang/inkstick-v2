import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { render } from '@inkstick/core';

const fixture = JSON.parse(await readFile(new URL('../examples/unranked-relationship-attachments.json', import.meta.url)));

const onRoute = (point, route) => route.slice(1).some((b,i) => {
  const a = route[i];
  const between = key => point[key] >= Math.min(a[key],b[key])-1e-6 && point[key] <= Math.max(a[key],b[key])+1e-6;
  return (Math.abs(a.x-b.x)<1e-6&&Math.abs(a.x-point.x)<1e-6&&between('y')) ||
    (Math.abs(a.y-b.y)<1e-6&&Math.abs(a.y-point.y)<1e-6&&between('x'));
});

test('unranked AssociationClass and note leaders share the measured relationship', async () => {
  for (const renderer of ['inkstick','excalidraw']) {
    const { layout, svg } = await render(fixture,{renderer});
    const index = layout.edges.findIndex(({edge})=>edge.id==='Return');
    const returned = layout.edges[index];
    const association = layout.associationClassLinks.find(link=>link.edgeIndex===index);
    const note = layout.noteLinks.find(link=>link.edgeIndex===index);
    assert.equal(association.classifier,'ReviewRecord');
    assert.equal(note.note,'ReturnReason');
    assert.ok(onRoute(association.points[0],returned.points));
    assert.ok(onRoute(note.points[0],returned.points));
    assert.deepEqual(layout.noteLinks.map(link=>link.note).sort(),['ReturnReason','ReviewNote']);
    assert.ok(svg.includes('data-association-class="ReviewRecord" data-association="Return"'));
    assert.ok(svg.includes('data-note-owner="ReturnReason" data-note-edge="Return"'));
  }
});

test('rank projections ignore the unranked connector and keep non-floating note contacts', async () => {
  const blank = {...fixture, nodes:fixture.nodes.map(node=>node.id==='ReturnReason'
    ? {...node,attachment:{...node.attachment,floating:true}} : node)};
  const { layout } = await render(blank);
  const nodes = new Map(layout.nodes.map(node=>[node.node.id,node]));
  assert.ok(nodes.get('Receive').x<nodes.get('Review').x&&nodes.get('Review').x<nodes.get('Archive').x);
  assert.deepEqual(layout.noteLinks.map(link=>link.note),['ReviewNote']);
  assert.equal(layout.associationClassLinks.length,1);
});
