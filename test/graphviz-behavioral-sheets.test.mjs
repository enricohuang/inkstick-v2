import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { layoutGraph, parseDiagram } from '@inkstick/core';

const load = async name => JSON.parse(await readFile(new URL(`../examples/${name}.json`, import.meta.url), 'utf8'));
const model = (input, engine, direction = input.direction) => parseDiagram({ ...input, direction, layoutOptions: { engine } });
const edges = layout => layout.edges.map(({ edge, points }) => {
  assert.ok(points.every(point => Number.isFinite(point.x) && Number.isFinite(point.y)));
  return [edge.kind,edge.from,edge.to];
});

test('ordered State Regions keep the same rule and transitions with Graphviz placement', async () => {
  const input = await load('state-regions');
  for (const renderer of ['inkstick','excalidraw']) {
    const [native,bundled] = await Promise.all(['elk','graphviz'].map(engine => layoutGraph(model(input,engine),{ renderer })));
    assert.deepEqual(edges(native),edges(bundled));
    assert.notDeepEqual(native.nodes.map(n=>[n.x,n.y]),bundled.nodes.map(n=>[n.x,n.y]));
    assert.deepEqual(bundled.separators.map(s=>[s.before,s.after,s.orientation]),native.separators.map(s=>[s.before,s.after,s.orientation]));
  }
});

test('Graphviz ranks workflow cells while their lane ownership remains authored', async () => {
  const input = await load('activity-swimlanes');
  for (const direction of ['down','right','up','left']) {
    const placed = await layoutGraph(model(input,'graphviz',direction));
    assert.deepEqual(edges(placed),input.edges.map(edge=>[edge.kind,edge.from,edge.to]));
    const lanes = new Map(placed.nodes.filter(n=>n.lane).map(n=>[n.node.id,n]));
    for (const cell of placed.nodes.filter(n=>!n.lane)) {
      const parent = lanes.get(cell.node.parent);
      assert.ok(parent && cell.x>=parent.x && cell.y>=parent.y && cell.x+cell.width<=parent.x+parent.width && cell.y+cell.height<=parent.y+parent.height);
    }
  }
});
