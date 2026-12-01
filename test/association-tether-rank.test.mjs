import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { render, rendererNames, validateModel } from '@inkstick/core';

const model = JSON.parse(await readFile(new URL('../examples/association-tether-rank.json', import.meta.url), 'utf8'));
const same = (a, b) => Math.abs(a - b) < 0.01;
const between = (value, a, b) => value >= Math.min(a, b) - 0.01 && value <= Math.max(a, b) + 0.01;
const onSegment = (point, a, b) => (same(point.x, a.x) && same(point.x, b.x) && between(point.y, a.y, b.y)) ||
  (same(point.y, a.y) && same(point.y, b.y) && between(point.x, a.x, b.x));

for (const renderer of rendererNames) test(`an unranked tether leaves both primary ranks and the box position intact in ${renderer}`, async () => {
  const { layout, svg } = await render(model, { renderer });
  const comparison = structuredClone(model);
  delete comparison.edges[0].associationAttachment;
  const bare = (await render(comparison, { renderer })).layout;
  assert.deepEqual(layout.nodes.map(({ x, y }) => [x, y]), bare.nodes.map(({ x, y }) => [x, y]));
  assert.deepEqual(layout.edges[0].points, bare.edges[0].points);
  const [tether] = layout.associationClassLinks;
  const path = layout.edges[0].points;
  assert.ok(path.slice(1).some((point, index) => onSegment(tether.points[0], path[index], point)));
  assert.equal(tether.classifier, 'Receipt');
  assert.match(svg, /data-association-attachment="Receipt"/);
});

test('the attachment rank flag accepts false and preserves the existing default when omitted', async () => {
  const input = structuredClone(model);
  input.edges[0].associationAttachment.rankConstraint = true;
  assert.ok(validateModel(input).diagnostics.some(row => row.path === 'edges.0.associationAttachment.rankConstraint'));
  delete input.edges[0].associationAttachment.rankConstraint;
  const defaulted = await render(input);
  assert.match(defaulted.svg, /data-association-attachment="Receipt"/);
  assert.deepEqual([defaulted.layout.edges[0].edge.from, defaulted.layout.edges[0].edge.to], ['Parcel','Scan']);
});
