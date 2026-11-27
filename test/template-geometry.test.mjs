import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { layoutGraph, render, rendererNames, validateModel } from '@inkstick/core';

const source = JSON.parse(await readFile(new URL('../examples/class-template.json', import.meta.url), 'utf8'));

test('a signature box is sized by the selected font and overhangs the Class body', async () => {
  const { diagram } = validateModel(source);
  for (const renderer of rendererNames) {
    const layout = await layoutGraph(diagram, { renderer });
    const [courier, dispatch] = layout.nodes;
    assert.ok(courier.template.width > 40);
    assert.ok(courier.template.height > 20);
    assert.equal(dispatch.template, undefined);
    assert.equal(dispatch.header.at(-1).text, 'Dispatch<Region>');
    const { svg } = await render(diagram, { renderer });
    const signature = svg.match(/<g data-template-owner="Courier">([\s\S]*?)<\/g>/)?.[1];
    assert.match(signature, /stroke-dasharray="[0-9]+ [0-9]+"/);
    assert.match(signature, /Item, Region/);
    assert.match(svg, /Dispatch&lt;Region&gt;/);
  }
});

test('edges keep their direction and reach the visible body on every layout axis', async () => {
  for (const direction of ['up', 'down', 'left', 'right']) {
    const { diagram } = validateModel({ ...source, direction });
    const { nodes: [courier], edges: [edge] } = await layoutGraph(diagram);
    const tip = edge.points[0];
    const top = courier.y + courier.template.height / 2;
    const right = courier.x + courier.width - 20;
    const bottom = courier.y + courier.height;
    assert.ok(tip.x === courier.x || tip.x === right || tip.y === top || tip.y === bottom);
    assert.equal(edge.edge.from, 'Courier');
    assert.equal(edge.edge.to, 'Dispatch');
    for (let i = 1; i < edge.points.length; i++) {
      assert.ok(edge.points[i - 1].x === edge.points[i].x || edge.points[i - 1].y === edge.points[i].y);
    }
  }
});

test('the graph default can select inline notation with a local box override', async () => {
  const { diagram } = validateModel({
    ...source, templateDisplay: 'inline', edges: [],
    nodes: [source.nodes[0], { ...source.nodes[1], templateDisplay: 'box', templateCaption: 'Region = World' }],
  });
  const { nodes: [inline, boxed] } = await layoutGraph(diagram);
  assert.equal(inline.header.at(-1).text, 'Courier<Item, Region>');
  assert.equal(inline.template, undefined);
  assert.deepEqual(boxed.template.lines, ['Region = World']);
});

test('signature labels require eligible owners and exclude compact Interfaces', () => {
  const single = node => validateModel({ type: 'class', nodes: [node] }).diagnostics.map(item => item.code);
  const classifier = source.nodes[0];
  assert.ok(single({ ...classifier, kind: 'package' }).includes('template-owner'));
  assert.ok(single({ ...classifier, kind: 'interface', interfaceNotation: 'circle' }).includes('interface-circle-template'));
  assert.ok(single({ ...classifier, templateParameters: undefined, templateCaption: 'Item' }).includes('template-caption-owner'));
  assert.deepEqual(single({ ...classifier, templateParameters: [' '] }), ['schema']);
});

test('a port on the overhung side remains on the classifier body', async () => {
  const { diagram } = validateModel({
    ...source,
    nodes: [{ ...source.nodes[0], ports: [{ id: 'queue', side: 'east', label: 'incoming' }] }, source.nodes[1]],
    edges: [{ from: 'Courier.queue', to: 'Dispatch', kind: 'dependency' }],
  });
  const { nodes: [courier], edges: [edge] } = await layoutGraph(diagram);
  const [port] = courier.ports;
  assert.equal(port.x + port.width / 2, courier.x + courier.width - 20);
  assert.ok(port.y > courier.y + courier.template.height);
  assert.deepEqual(edge.points[0], { x: port.x + port.width / 2, y: port.y + port.height / 2 });
});
