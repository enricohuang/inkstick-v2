import assert from 'node:assert/strict';
import test from 'node:test';
import { diagram, layoutGraph } from '@inkstick/core';

const model = diagram('class', { direction: 'right' }).layoutEngine('graphviz')
  .node('package','Receiving').within('Receiving', scope => scope.class('Gate').class('Dock'))
  .node('package','Shipping').within('Shipping', scope => scope.class('Bay'))
  .associate('Gate','Dock',{ label: 'accept' }).associate('Dock','Bay',{ label: 'dispatch' }).build();

function contains(frame, child) {
  return frame.x < child.x && frame.y < child.y &&
    frame.x + frame.width > child.x + child.width && frame.y + frame.height > child.y + child.height;
}
function onFace(node, point) {
  const tolerance = 3;
  return point.x >= node.x - tolerance && point.x <= node.x + node.width + tolerance &&
    point.y >= node.y - tolerance && point.y <= node.y + node.height + tolerance &&
    [point.x-node.x,node.x+node.width-point.x,point.y-node.y,node.y+node.height-point.y]
      .some(value => Math.abs(value) < tolerance);
}

test('Graphviz packs measured children and restores both real endpoint boundaries', async () => {
  for (const renderer of ['inkstick','excalidraw']) {
    const result = await layoutGraph(model, { renderer });
    const [receiving,gate,dock,shipping,bay] = result.nodes;
    assert.ok(contains(receiving,gate) && contains(receiving,dock) && contains(shipping,bay));
    assert.ok(shipping.x > receiving.x + receiving.width);
    assert.ok(dock.x > gate.x + gate.width);
    assert.ok(onFace(gate,result.edges[0].points[0]) && onFace(dock,result.edges[0].points.at(-1)));
    assert.ok(onFace(dock,result.edges[1].points[0]) && onFace(bay,result.edges[1].points.at(-1)));
    assert.ok(result.edges[1].labels[0].x >= receiving.x + receiving.width - 3);
  }
});

test('parent-to-child relationships and inner loops keep separately attached routes', async () => {
  const other = diagram('class').layoutEngine('graphviz')
    .class('Terminal').within('Terminal', scope => scope.class('Dock'))
    .associate('Terminal','Dock',{ label: 'owns' }).associate('Dock','Dock',{ label: 'retry' }).build();
  const result = await layoutGraph(other);
  const [terminal,dock] = result.nodes;
  assert.ok(contains(terminal,dock));
  assert.ok(onFace(terminal,result.edges[0].points[0]) && onFace(dock,result.edges[0].points.at(-1)));
  assert.ok(result.edges[1].points.length > 4);
});
