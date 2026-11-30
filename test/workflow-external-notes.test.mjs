import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { diagram, extractDiagramMetadata, parseModel, render, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/workflow-external-notes.json', import.meta.url), 'utf8'));
const body = { ...example, nodes: example.nodes.filter(node => node.kind !== 'note') };
const box = (layout, id) => layout.nodes.find(node => node.node.id === id);
const overlap = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const epsilon = 0.01;
const same = (a, b) => assert.ok(Math.abs(a - b) < epsilon, `${a} differs from ${b}`);

function contact(point, target, side) {
  const horizontal = side === 'left' || side === 'right';
  const cross = horizontal ? 'x' : 'y', along = horizontal ? 'y' : 'x';
  const width = horizontal ? 'width' : 'height', height = horizontal ? 'height' : 'width';
  const distance = side === 'right' || side === 'bottom' ? target[width] : 0;
  return Math.abs(point[cross] - target[cross] - distance) < epsilon &&
    point[along] >= target[along] - epsilon && point[along] <= target[along] + target[height] + epsilon;
}

for (const renderer of ['inkstick', 'excalidraw']) {
  test(`${renderer} routes whole-scope notes to exposed faces without changing body geometry`, async () => {
    for (const direction of ['down', 'up', 'left', 'right']) {
      const before = (await render({ ...body, direction }, { renderer })).layout;
      for (const side of ['left', 'right', 'top', 'bottom']) {
        const nodes = example.nodes.map(node => node.attachment
          ? { ...node, attachment: { ...node.attachment, position: side } } : node);
        const input = parseModel({ ...example, nodes, direction });
        const { layout, svg } = await render(input, { renderer, metadata: true });
        assert.deepEqual(extractDiagramMetadata(svg).model, input);
        const dx = box(layout, 'intake').x - box(before, 'intake').x;
        const dy = box(layout, 'intake').y - box(before, 'intake').y;
        for (const prior of before.nodes) {
          const current = box(layout, prior.node.id);
          same(prior.x + dx, current.x);
          same(prior.y + dy, current.y);
          same(prior.width, current.width);
          same(prior.height, current.height);
        }
        assert.deepEqual(before.edges[0].edge, layout.edges[0].edge);
        assert.equal(before.edges[0].points.length, layout.edges[0].points.length);
        before.edges[0].points.forEach((prior, index) => {
          const current = layout.edges[0].points[index];
          same(prior.x + dx, current.x);
          same(prior.y + dy, current.y);
        });
        const lanes = layout.nodes.filter(node => node.lane);
        const comments = layout.nodes.filter(node => node.node.kind === 'note');
        for (const note of comments) {
          assert.ok(lanes.every(lane => !overlap(note, lane)));
          assert.ok(comments.every(other => other === note || !overlap(note, other)));
          assert.ok(note.x >= 0 && note.y >= 0 && note.x + note.width <= layout.width && note.y + note.height <= layout.height);
        }
        const laneLeader = layout.edges.find(route => route.edge.from === 'responsibility');
        assert.equal(laneLeader.derived, 'note-attachment');
        assert.ok(contact(laneLeader.points.at(-1), box(layout, 'intake'), side), side);
        const partitionLeader = layout.edges.find(route => route.edge.from === 'records');
        assert.equal(partitionLeader.edge.to, 'checks-intake');
        assert.equal(box(layout, 'records').notePointer.routed, true);
        const receivers = ['checks-intake', 'checks-archive'].map(id => box(layout, id));
        assert.ok(receivers.some(receiver => contact(partitionLeader.points.at(-1), receiver, side)), side);
        assert.equal(layout.noteLinks.find(link => link.note === 'transport').edgeIndex, 0);
      }
    }
  });
}

test('note chains and floating scope notes keep their own placement and preserve one explicit leader', async () => {
  const input = parseModel({ ...example, nodes: [
    { id: 'clarification', kind: 'note', attachment: { of: 'records', position: 'top' } },
    ...example.nodes,
    { id: 'floating', kind: 'note', attachment: { of: 'archive', position: 'bottom', floating: true } },
  ], edges: [{ from: 'intake', to: 'responsibility', kind: 'annotation', label: 'responsibility' }, ...example.edges] });
  const { layout } = await render(input);
  assert.ok(layout.edges.some(route => route.edge.from === 'clarification' && route.edge.to === 'records'));
  assert.ok(layout.edges.every(route => route.edge.from !== 'floating' && route.edge.to !== 'floating'));
  const explicit = layout.edges.filter(route => route.edge.to === 'responsibility' || route.edge.from === 'responsibility');
  assert.equal(explicit.length, 1);
  assert.equal(explicit[0].derived, undefined);
  assert.equal(layout.edges[0], explicit[0]);
  assert.equal(layout.noteLinks.find(route => route.note === 'transport').edgeIndex, 1);
  assert.equal(explicit[0].labels[0].lines.join(' '), 'responsibility');
  assert.ok(contact(explicit[0].points[0], box(layout, 'intake'), 'left'));
  assert.ok(!overlap(box(layout, 'clarification'), box(layout, 'records')));
});

test('empty and virtual single lanes can receive external notes and still reject workflow edges', async () => {
  const empty = diagram('flowchart').swimlane('review')
    .note('guide', 'Quality procedure', { attachment: { of: 'review', position: 'top' } }).build();
  const { layout: framed } = await render(empty);
  assert.ok(contact(framed.edges[0].points.at(-1), box(framed, 'review'), 'top'));
  const single = { ...empty, layoutOptions: { swimlaneFrames: 'multiple' },
    nodes: [...empty.nodes, { id: 'check', kind: 'process', parent: 'review' }] };
  const { layout, svg } = await render(single);
  assert.equal(box(layout, 'review').laneFrame, false);
  assert.ok(contact(layout.edges[0].points.at(-1), box(layout, 'review'), 'top'));
  assert.match(svg, /Quality procedure/);
  const invalid = { ...single, edges: [{ from: 'review', to: 'check', kind: 'control-flow' }] };
  assert.ok(validateModel(invalid).diagnostics.some(row => row.code === 'swimlane-endpoint'));
});
