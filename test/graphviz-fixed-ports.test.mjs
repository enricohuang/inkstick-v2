import assert from 'node:assert/strict';
import test from 'node:test';
import { diagram, layoutGraph } from '@inkstick/core';

function composite(renderer, labels, options = {}) {
  const model = diagram('composite-structure',{ direction: 'right', layoutOptions: options }).layoutEngine('graphviz')
    .part('Scanner','Scanner',{ ports: [{ id: 'send', side: 'east', label: labels[0] }] })
    .part('Printer','Printer',{ ports: [{ id: 'receive', side: 'west', label: labels[1] }] })
    .connect('Scanner.send','Printer.receive','connector',{ label: 'manifest' }).build();
  return layoutGraph(model,{ renderer });
}

test('Graphviz reserves the renderer-measured port captions and uses both authored port faces', async () => {
  for(const renderer of ['inkstick','excalidraw']) {
    const [short,long] = await Promise.all([composite(renderer,['','']),
      composite(renderer,['pallet release to occupied loading doors','manifest intake for dispatch'])]);
    assert.ok(long.width > short.width + 80);
    const [scanner,printer] = long.nodes;
    const [left,right] = [scanner.ports[0],printer.ports[0]];
    const [edge] = long.edges;
    assert.deepEqual([edge.edge.from,edge.edge.to],['Scanner.send','Printer.receive']);
    assert.deepEqual(edge.points[0], { x: left.x + left.width, y: left.y + left.height / 2 });
    assert.deepEqual(edge.points.at(-1), { x: right.x, y: right.y + right.height / 2 });
    assert.ok(left.caption.x > left.x && right.caption.x < right.x);
  }
});

test('Graphviz keeps a Map-row endpoint on its measured table row', async () => {
  const model = diagram('object', { direction: 'right' }).layoutEngine('graphviz')
    .map('Registry','Registry',[{ key:'first',value:'one' },{ key:'second',value:'two' }])
    .object('Notice').connect('Registry','Notice','link',{ fromEntry:'second' }).build();
  const layout = await layoutGraph(model);
  const map = layout.nodes[0];
  const row = map.mapTable.rows[1];
  assert.equal(layout.edges[0].points[0].x,map.x + map.width);
  assert.equal(layout.edges[0].points[0].y,map.y + map.headerHeight + row.offset + row.height / 2);
});
