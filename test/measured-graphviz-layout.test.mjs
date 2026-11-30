import assert from 'node:assert/strict';
import test from 'node:test';
import { diagram, layoutGraph, parseDiagram, renderSvg } from '@inkstick/core';

function build(direction, options) {
  return diagram('class', { direction, layoutOptions: options }).layoutEngine('graphviz')
    .class('Intake').class('Dispatch').class('Holding')
    .associate('Intake', 'Dispatch', { label: 'release a manifest' }).associate('Intake', 'Holding').build();
}

test('the measured Graphviz selector survives a canonical roundtrip and paints both styles', async () => {
  const model = build('right', { nodeSpacing: 36 });
  assert.deepEqual(model.layoutOptions, { nodeSpacing: 36, engine: 'graphviz' });
  assert.deepEqual(parseDiagram(JSON.parse(JSON.stringify(model))), model);
  for (const renderer of ['inkstick','excalidraw']) {
    const layout = await layoutGraph(model, { renderer });
    assert.ok(layout.nodes.slice(1).every(node => node.x > layout.nodes[0].x));
    assert.deepEqual(layout.edges.map(row => [row.edge.from,row.edge.to]), [['Intake','Dispatch'],['Intake','Holding']]);
    assert.ok(layout.edges.flatMap(row => row.labels).some(label => label.lines.join('').includes('release a manifest')));
    assert.match(await renderSvg(model, { renderer }), /release a manifest/);
  }
});

test('Graphviz keeps self-loop geometry with finite connected points', async () => {
  const model = diagram('class').layoutEngine('graphviz').class('Holding').associate('Holding','Holding',{ label: 'retry' }).build();
  const layout = await layoutGraph(model);
  const points = layout.edges[0].points;
  assert.ok(points.length > 4);
  assert.ok(points.every(({ x,y }) => Number.isFinite(x) && Number.isFinite(y)));
  assert.notDeepEqual(points[0], points.at(-1));
});

test('explicit ELK retains the default geometry, and Graphviz honors rank spacing', async () => {
  const narrow = build('up', { rankSpacing: 20 });
  const wide = build('up', { rankSpacing: 220 });
  const [a,b] = await Promise.all([layoutGraph(narrow),layoutGraph(wide)]);
  assert.ok(b.height > a.height + 150);
  assert.ok(a.nodes[0].y > a.nodes[1].y);
  const ordinary = { ...narrow, layoutOptions: { rankSpacing: 20 } };
  assert.deepEqual(await layoutGraph(ordinary), await layoutGraph({ ...ordinary, layoutOptions: { engine: 'elk', rankSpacing: 20 } }));
});
