import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { ArrowShaftSchema, exportXmi, ParallelArrowSchema, render, rendererNames, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/graph-parallel-arrows.json', import.meta.url), 'utf8'));
const parse = svg => new DOMParser().parseFromString(svg, 'image/svg+xml');
const groups = node => Array.from(node.getElementsByTagName('g'));
const edgeGroup = (svg, id) => groups(parse(svg)).find(node => node.getAttribute('data-edge') === id);
const shafts = node => groups(node).filter(group => group.hasAttribute('data-arrow-shaft'));

for (const renderer of rendererNames) {
  test(`${renderer} draws independent parallel shafts on one semantic relationship`, async () => {
    const result = await render(example, { renderer, metadata: false });
    const root = edgeGroup(result.svg, 'copies');
    assert.equal(root.getAttribute('data-target-marker'), 'open');
    const painted = shafts(root);
    assert.deepEqual(painted.map(shaft => Number(shaft.getAttribute('data-shaft-offset'))), [-8, 4]);
    assert.deepEqual(painted.map(shaft => shaft.getAttribute('data-shaft-color')), ['#b62531', '#365eaa']);
    assert.match(painted[0].toString(), /stroke-dasharray=/);
    assert.match(painted[0].toString(), /stroke="#7652a1"/);
    assert.doesNotMatch(painted[1].toString(), /stroke="#7652a1"/);
    assert.equal(shafts(edgeGroup(result.svg, 'storage'))[0].getAttribute('data-arrow-shaft'), '1');
    assert.equal(result.layout.edges.length, 2);
    assert.equal(result.layout.edges[0].labels.length, 1);
    const route = result.layout.edges[0].points;
    const label = result.layout.edges[0].labels[0];
    assert.ok(label.y >= route[0].y + 9 || label.y + label.height <= route[0].y - 9);
    assert.equal((await render(example, { renderer, metadata: false })).svg, result.svg);
  });
}

test('parallel strokes expand their viewport and preserve hidden slot geometry', async () => {
  const [edge] = example.edges;
  const defaultEdge = { ...edge, style: undefined };
  const view = { ...example, edges: [defaultEdge] };
  const ordinary = await render(view, { metadata: false });
  const large = await render({ ...view, edges: [{ ...edge, style: { parallel: { gap: 256, shafts: [{}, {}] } } }] },
    { metadata: false });
  assert.ok(large.height > ordinary.height);
  assert.ok(large.layout.nodes.every(node => node.y >= 0));
  assert.equal(shafts(edgeGroup(large.svg, 'copies')).length, 2);
  const bothHidden = await render({ ...view, edges: [{ ...edge, style: { parallel: {
    gap: 256, shafts: [{ hidden: true }, { hidden: true }],
  } } }] }, { metadata: false });
  assert.equal(edgeGroup(bothHidden.svg, 'copies'), undefined);
  assert.equal(bothHidden.layout.edges[0].labels[0].lines.join(' '), 'File two copies');
  assert.equal(bothHidden.height, ordinary.height);
});

test('a parallel self relationship keeps finite routes and ordinary endpoint glyphs', async () => {
  const edge = { ...example.edges[0], to: 'Desk' };
  const result = await render({ ...example, edges: [edge] }, { metadata: false });
  const root = edgeGroup(result.svg, 'copies');
  assert.equal(shafts(root).length, 2);
  assert.equal(root.getAttribute('data-target-marker'), 'open');
  assert.doesNotMatch(root.toString(), /NaN|Infinity/);
  assert.ok(result.layout.edges[0].points.length > 2);
});

test('parallel shaft schema and drawing XMI preserve authored values and graph ownership', () => {
  assert.equal(ArrowShaftSchema.safeParse({ headColor: 'none', width: 0 }).success, true);
  assert.equal(ParallelArrowSchema.safeParse({ shafts: [{}] }).success, false);
  assert.equal(ParallelArrowSchema.safeParse({ shafts: [{}, {}], gap: 257 }).success, false);
  assert.equal(ParallelArrowSchema.safeParse({ shafts: Array.from({ length: 33 }, () => ({})) }).success, false);
  const illegal = { ...example, styleRules: [{ selector: { target: 'edge' }, style: example.edges[0].style }] };
  assert.equal(validateModel(illegal).ok, false);
  assert.deepEqual(exportXmi(example).model.edges.map(edge => edge.style), example.edges.map(edge => edge.style));
});
