import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, edgeNotation, parseModel, render, rendererNames, validateModel } from '@inkstick/core';

const source = JSON.parse(await readFile(new URL('../examples/flowchart.json', import.meta.url), 'utf8'));

test('Flowchart builder and JSON keep control flow and guided loop identities', () => {
  const built = diagram('flowchart', { title: source.title })
    .node('terminator', 'Arrive', 'Parcel arrives').node('input-output', 'Scan', 'Read the barcode')
    .decision('Check', 'Barcode readable?').process('Record', 'Record the pickup code').node('terminator', 'Store', 'Parcel registered')
    .connect('Arrive', 'Scan').connect('Scan', 'Check').connect('Check', 'Scan', undefined, { guard: 'retry' })
    .connect('Check', 'Record', undefined, { guard: 'readable' }).connect('Record', 'Store').build();
  assert.deepEqual(built, parseModel(source));
  assert.ok(built.edges.every(edge => edgeNotation(edge).target === 'open'));
});

test('Flowcharts reject UML association notation as a control-flow edge', () => {
  const result = validateModel({ ...source, edges: [{ from: 'Arrive', to: 'Scan', kind: 'association' }] });
  assert.deepEqual(result.diagnostics.map(({ code, path }) => [code, path]), [['notation', 'edges.0.kind']]);
});

for (const renderer of rendererNames) test(`Flowchart branches meet the decision outline in ${renderer}`, async () => {
  const { layout, svg } = await render(source, { renderer });
  for (const kind of ['process', 'terminator', 'decision', 'input-output']) assert.ok(svg.includes(`data-workflow-shape="${kind}"`));
  assert.match(svg, /\[retry\]/);
  assert.match(svg, /\[readable\]/);
  const check = layout.nodes.find(node => node.node.id === 'Check');
  const rx = check.width / 2, ry = check.height / 2;
  for (const { edge, points } of layout.edges) {
    if (edge.from !== 'Check' && edge.to !== 'Check') continue;
    const point = edge.from === 'Check' ? points[0] : points.at(-1);
    const radius = Math.abs((point.x - check.x - rx) / rx) + Math.abs((point.y - check.y - ry) / ry);
    assert.ok(Math.abs(radius - 1) < 0.001);
  }
  assert.deepEqual(layout.edges.map(({ edge }) => [edge.from, edge.to]), source.edges.map(edge => [edge.from, edge.to]));
});

test('a decision with no caption fits a compact glyph', async () => {
  const graph = diagram('flowchart').process('Input').decision('Condition').connect('Input', 'Condition').build();
  const { layout } = await render(graph);
  const [process, decision] = layout.nodes;
  assert.equal(decision.node.label, '');
  assert.ok(decision.width < process.width);
  assert.ok(decision.y > process.y);
});
