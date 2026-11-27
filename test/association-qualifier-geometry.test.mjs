import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { layoutGraph, render, rendererNames, validateModel } from '@inkstick/core';

const source = JSON.parse(await readFile(new URL('../examples/association-qualifiers.json', import.meta.url), 'utf8'));
const exampleEdge = source.edges[0];
const layout = async input => {
  const result = validateModel(input);
  assert.deepEqual(result.diagnostics, []);
  return layoutGraph(result.diagram);
};
const near = (a, b) => Math.abs(a - b) < 0.00001;
const orthogonal = points => points.every((p, i) => i === 0 || near(p.x, points[i - 1].x) || near(p.y, points[i - 1].y));

test('qualifiers attach to owning ends and retain Association orientation on all layout axes', async () => {
  for (const direction of ['up', 'down', 'left', 'right']) {
    const result = await layout({ ...source, direction });
    const [association] = result.edges;
    const [from, to] = result.qualifiers;
    assert.deepEqual([from.owner, to.owner], ['Depot', 'Route']);
    assert.deepEqual([association.edge.from, association.edge.to], ['Depot', 'Route']);
    for (const qualifier of [from, to]) {
      const box = result.nodes.find(node => node.node.id === qualifier.owner);
      const tip = qualifier.end === 'from' ? association.points[0] : association.points.at(-1);
      const { x, y, width, height } = qualifier;
      const sides = {
        east: [x, box.x + box.width, x + width, y + height / 2],
        west: [x + width, box.x, x, y + height / 2],
        north: [y + height, box.y, x + width / 2, y],
        south: [y, box.y + box.height, x + width / 2, y + height],
      };
      const [inside, boundary, outerX, outerY] = sides[qualifier.side];
      assert.ok(near(inside, boundary));
      assert.ok(near(tip.x, outerX) && near(tip.y, outerY));
    }
    assert.ok(orthogonal(association.points));
  }
});

test('ordered qualifier rows and endpoint labels render with each bundled font', async () => {
  for (const renderer of rendererNames) {
    const { svg } = await render(source, { renderer });
    const sourceLabel = svg.match(/<g data-qualifier-edge="routes" data-qualifier-owner="Depot" data-qualifier-end="from">([\s\S]*?)<\/g>/)?.[1];
    assert.match(sourceLabel, /zone: Zone[\s\S]*day: Weekday \[1\]/);
    assert.match(svg, /departure : Time/);
    assert.match(svg, /matching routes/);
  }
});

test('visual containment keeps qualifier touches on the compound route', async () => {
  const result = await layout({
    ...source, nodes: [{ id: 'Routes', kind: 'package' }, ...source.nodes.map(n => ({ ...n, parent: 'Routes' }))],
  });
  const [container] = result.nodes;
  assert.ok(result.qualifiers.every(box => box.x > container.x && box.y > container.y));
  assert.ok(orthogonal(result.edges[0].points));
});

test('a qualifier on an AssociationClass path keeps its independent class attachment', async () => {
  const result = await layout({
    ...source,
    nodes: [...source.nodes, { id: 'RouteMatch', kind: 'association-class' }],
    edges: [{ ...exampleEdge, associationClass: 'RouteMatch' }],
  });
  const [link] = result.associationClassLinks;
  assert.equal(result.qualifiers.length, 2);
  assert.ok(result.edges[0].points.some(point => near(point.x, link.points[0].x) && near(point.y, link.points[0].y)));
});

test('template and qualifier boxes occupy different borders when they share an owner', async () => {
  const result = await layout({
    ...source, direction: 'up',
    nodes: [{ ...source.nodes[0], templateParameters: ['DeliverySlot', 'RouteScope'] }, source.nodes[1]],
  });
  const [template] = result.nodes;
  const qualifier = result.qualifiers.find(item => item.owner === 'Depot');
  assert.equal(qualifier.side, 'north');
  assert.ok(qualifier.x + qualifier.width <= template.x + template.width - template.template.width);
  assert.ok(near(qualifier.y + qualifier.height, template.y + template.template.height / 2));
});

test('qualifier declarations reject duplicate keys, wrong multiplicity and mixed display forms', () => {
  const errors = edge => validateModel({ ...source, edges: [{ ...exampleEdge, ...edge }] }).diagnostics.map(item => item.code);
  assert.ok(errors({ sourceQualifierLabel: 'other' }).includes('qualifier-display-conflict'));
  assert.ok(errors({ sourceQualifiers: [{ name: 'repeat' }, { name: 'repeat' }] }).includes('duplicate-qualifier'));
  assert.ok(errors({ sourceQualifiers: [{ name: 'optional', multiplicity: '0..1' }] }).includes('qualifier-multiplicity'));
  assert.ok(errors({ kind: 'dependency' }).includes('qualifier-kind'));
});
