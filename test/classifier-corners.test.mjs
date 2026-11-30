import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { applyStyleRules, diagram, extractDiagramMetadata, parseModel, render, validate } from '@inkstick/core';
import { boxCorners, cornerBoxContact, cornerBoxPath } from '../dist/render/corners.js';

const source = JSON.parse(await readFile(new URL('../examples/classifier-corners.json', import.meta.url), 'utf8'));

test('rounded and cut boxes intersect the same contour on all four sides', () => {
  const box = { x: 10, y: 20, width: 120, height: 80 };
  const rounded = boxCorners(box, { cornerRadius: 1e100 });
  const cut = boxCorners(box, { cornerRadius: 30, cornerCut: 12 });
  assert.deepEqual(rounded, { radius: 40, cut: 0 });
  assert.deepEqual(cut, { radius: 0, cut: 12 });
  assert.match(cornerBoxPath(box, rounded), /Q 130 20 130 60/);
  assert.match(cornerBoxPath(box, cut), /L 130 32/);
  for (const [corners, along, inset] of [[rounded, 10, 10], [cut, 4, 8]]) {
    assert.deepEqual(cornerBoxContact(box, corners, 'north', 10 + along), { x: 10 + along, y: 20 + inset });
    assert.deepEqual(cornerBoxContact(box, corners, 'south', 10 + along), { x: 10 + along, y: 100 - inset });
    assert.deepEqual(cornerBoxContact(box, corners, 'west', 20 + along), { x: 10 + inset, y: 20 + along });
    assert.deepEqual(cornerBoxContact(box, corners, 'east', 20 + along), { x: 130 - inset, y: 20 + along });
  }
});

test('corner rules keep canonical intent and stay off relationship strokes', () => {
  const input = diagram('class', { styleRules: [{ selector: { target: 'element' }, style: { cornerRadius: 18 } }] })
    .class('Receipt', 'Receipt', { style: { cornerCut: 9 } }).class('Review').depend('Receipt', 'Review').build();
  const projected = applyStyleRules(input);
  assert.deepEqual(projected.nodes[0].style, { cornerRadius: 18, cornerCut: 9 });
  assert.equal(projected.edges[0].style, undefined);
  assert.deepEqual(parseModel(input), input);
  for (const value of [-1, '8', Infinity]) {
    assert.equal(validate({ type: 'class', nodes: [{ id: 'Receipt', kind: 'class', style: { cornerCut: value } }] }).ok, false);
  }
  assert.equal(validate({ ...input, edges: [{ from: 'Receipt', to: 'Review', style: { cornerRadius: 3 } }] }).ok, false);
});

test('both renderers preserve marker direction and measure caption and port clearance', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const model = parseModel(source);
    const { svg, layout } = await render(model, { renderer, metadata: true });
    const [receipt, review, archive] = layout.nodes;
    assert.ok(receipt.cornerInset > 0);
    assert.equal(review.cornerInset, 18);
    assert.equal(archive.cornerInset, undefined);
    assert.equal(review.ports[0].width, review.ports[0].height);
    assert.deepEqual(layout.edges.map(({ edge }) => [edge.from, edge.to]), [
      ['Receipt', 'Review.submitted'], ['Review', 'Archive'],
    ]);
    for (const edge of layout.edges) for (const [index, point] of edge.points.entries()) {
      const previous = edge.points[index - 1];
      if (previous) assert.ok(Math.abs(previous.x - point.x) < .02 || Math.abs(previous.y - point.y) < .02);
    }
    assert.deepEqual(extractDiagramMetadata(svg).model, model);
    const patterned = structuredClone(source);
    patterned.nodes[0].style = { cornerRadius: 32, fill: 'dots', roughness: 1 };
    const first = await render(patterned, { renderer });
    assert.equal(first.svg, (await render(patterned, { renderer })).svg);
    assert.notEqual(first.svg, (await render({ ...patterned, seed: 20 }, { renderer })).svg);
  }
});
