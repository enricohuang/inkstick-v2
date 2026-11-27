import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { layoutGraph, render, rendererNames, validateModel } from '@inkstick/core';

const source = JSON.parse(await readFile(new URL('../examples/association-class.json', import.meta.url), 'utf8'));
const [exampleEdge] = source.edges;
const layout = async input => {
  const result = validateModel(input);
  assert.deepEqual(result.diagnostics, []);
  return layoutGraph(result.diagram);
};
const pointOn = ({ x, y }, box) =>
  ((x === box.x || x === box.x + box.width) && box.y <= y && y <= box.y + box.height) ||
  ((y === box.y || y === box.y + box.height) && box.x <= x && x <= box.x + box.width);
const orthogonal = points => points.every((p, i) => i === 0 || p.x === points[i - 1].x || p.y === points[i - 1].y);

test('binary layout joins both original ends through the dashed attachment point', async () => {
  for (const direction of ['up', 'down', 'left', 'right']) {
    const result = await layout({ ...source, direction });
    const [path] = result.edges;
    const [link] = result.associationClassLinks;
    const nodes = new Map(result.nodes.map(node => [node.node.id, node]));
    assert.equal(nodes.size, 3);
    assert.equal(result.edges.length, 1);
    assert.equal(link.edgeIndex, 0);
    assert.equal(link.classifier, 'Enrolment');
    assert.ok(path.points.some(p => p.x === link.points[0].x && p.y === link.points[0].y));
    assert.ok(pointOn(path.points[0], nodes.get('Participant')));
    assert.ok(pointOn(path.points.at(-1), nodes.get('Workshop')));
    assert.ok(pointOn(link.points.at(-1), nodes.get('Enrolment')));
    assert.ok(orthogonal(path.points) && orthogonal(link.points));
  }
});

test('compound layout uses the same scope for the Association path and box', async () => {
  const result = await layout({
    ...source,
    nodes: [{ id: 'Workshops', kind: 'package' }, ...source.nodes.map(node => ({ ...node, parent: 'Workshops' }))],
  });
  const [path] = result.edges;
  const [link] = result.associationClassLinks;
  const parent = result.nodes[0];
  assert.ok(path.points.every(p => p.x > parent.x && p.y > parent.y && p.x < parent.x + parent.width && p.y < parent.y + parent.height));
  assert.ok(path.points.some(p => p.x === link.points[0].x && p.y === link.points[0].y));
});

test('a reflexive binary Association has one layout junction and one canonical edge', async () => {
  const result = await layout({
    ...source, edges: [{ ...exampleEdge, to: 'Participant' }],
  });
  assert.equal(result.edges.length, 1);
  const path = result.edges[0];
  const participant = result.nodes.find(node => node.node.id === 'Participant');
  assert.ok(pointOn(path.points[0], participant));
  assert.ok(pointOn(path.points.at(-1), participant));
  assert.ok(orthogonal(path.points));
});

test('explicit attachment to an n-ary Association keeps the box link markerless', async () => {
  const input = {
    ...source,
    nodes: [...source.nodes, { id: 'Session', kind: 'class' }, { id: 'Registration', kind: 'association' }],
    edges: [
      ...['Workshop', 'Participant', 'Session'].map(from => ({ from, to: 'Registration', kind: 'association' })),
      { from: 'Enrolment', to: 'Registration', kind: 'association-class-binding' },
    ],
  };
  const { svg } = await render(input);
  const link = svg.match(/<g data-edge="3"[^>]*>([\s\S]*?)<\/g>/);
  assert.match(link[0], /data-source-marker="none" data-target-marker="none"/);
  assert.match(link[0], /data-association-class="Enrolment" data-association="Registration"/);
  assert.match(link[1], /stroke-dasharray/);
});

test('both renderers paint the attachment and keep end roles on the Association path', async () => {
  for (const renderer of rendererNames) {
    const { svg } = await render(source, { renderer });
    const link = svg.match(/<g data-association-class="Enrolment" data-association="enrolment">([\s\S]*?)<\/g>/);
    assert.match(link[1], /stroke-dasharray/);
    assert.match(svg, /data-label-edge="enrolment"/);
    assert.match(svg, /participants/);
    assert.match(svg, /confirmed: Boolean/);
  }
});

test('an AssociationClass must be linked once and cannot be one of its own ends', () => {
  const codes = input => validateModel(input).diagnostics.map(item => item.code);
  assert.ok(codes({ ...source, edges: [] }).includes('association-class-link'));
  assert.ok(codes({ ...source, edges: [exampleEdge, { ...exampleEdge, id: 'duplicate' }] }).includes('association-class-link'));
  assert.ok(codes({ ...source, edges: [{ ...exampleEdge, from: 'Enrolment' }] }).includes('association-class-self'));
  assert.ok(codes({ ...source, edges: [{ ...exampleEdge, associationClass: 'Workshop' }] }).includes('association-class-reference'));
  assert.ok(codes({
    ...source, nodes: [{ id: 'OtherScope', kind: 'package' }, ...source.nodes.map(node =>
      node.id === 'Workshop' ? { ...node, parent: 'OtherScope' } : node)],
  }).includes('association-class-container'));
});
