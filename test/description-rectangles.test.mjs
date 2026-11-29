import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { descriptionShapeDefinitions, descriptionShapes, diagram, exportXmi, render, rendererNames, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/description-rectangles.json', import.meta.url), 'utf8'));
const boxShapes = ['agent', 'card', 'frame', 'label', 'rectangle'];

test('shape definitions supply the corresponding builder role and explicit containment policy', () => {
  assert.deepEqual(descriptionShapes.filter(shape => boxShapes.includes(shape)), boxShapes);
  const model = diagram('package');
  for (const shape of boxShapes) model.description(shape, shape);
  assert.deepEqual(model.build().nodes.map(node => [node.id, node.kind, node.descriptionShape]),
    boxShapes.map(shape => [shape, 'group', shape]));
  assert.deepEqual(boxShapes.map(shape => descriptionShapeDefinitions[shape].nestable), [false, true, true, false, true]);
  for (const shape of ['agent', 'label']) {
    const node = { id: 'leaf', kind: 'group', descriptionShape: shape };
    const container = validateModel({ type: 'package', nodes: [{ ...node, container: true }] });
    assert.deepEqual(container.diagnostics.map(row => [row.code, row.path]), [['container-owner', 'nodes.0.container']]);
    const occupied = validateModel({ type: 'package', nodes: [node, { id: 'box', kind: 'package', parent: 'leaf' }] });
    assert.deepEqual(occupied.diagnostics.map(row => [row.code, row.path]), [
      ['description-container', 'nodes.0.descriptionShape'], ['invalid-parent', 'nodes.1.parent'],
    ]);
  }
});

test('visual frames retain their presentation roles in Package and State XMI', () => {
  const structured = exportXmi(example);
  assert.equal(structured.packageCount, 1);
  assert.equal(structured.relationshipCount, 0);
  assert.equal(structured.model.nodes[0].descriptionShape, 'frame');
  const state = diagram('state').description('frame', 'outer', 'Pickup view').within('outer', builder => builder.state('ready')).build();
  const report = exportXmi(state);
  assert.equal(report.commentCount, 1);
  assert.equal(report.stateCount, 1);
  assert.match(report.xml, /xmi:type="uml:Comment"[^>]*body="Pickup view"/);
});

for (const renderer of rendererNames) {
  test(`${renderer} seeds dots inside rounded Card and Agent paths`, async () => {
    const model = diagram('package', { seed: 53 });
    for (const shape of ['card', 'agent']) {
      model.description(shape, shape, shape, { style: { background: '#dfebd7', fill: 'dots' } });
    }
    const input = model.build();
    const { svg } = await render(input, { renderer });
    const hash = text => createHash('sha256').update(text).digest('hex');
    const tiles = text => [...text.matchAll(/<pattern id="([^"]+)" data-frame-pattern="dots"/g)].map(match => match[1]);
    assert.equal(hash((await render(input, { renderer })).svg), hash(svg));
    assert.equal(tiles(svg).length, 2);
    for (const tile of tiles(svg)) assert.ok(svg.includes(`fill="url(#${tile})"`));
    const reseeded = await render({ ...input, seed: 67 }, { renderer });
    assert.equal(tiles(reseeded.svg).length, 2);
    assert.ok(tiles(svg).every(tile => !tiles(reseeded.svg).includes(tile)));
  });

  test(`${renderer} measures the frame tab and keeps unpainted labels transparent`, async () => {
    const { svg, layout } = await render(example, { renderer });
    const document = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const groups = [...document.getElementsByTagName('g')];
    const stencil = shape => groups.find(group => group.getAttribute('data-description-shape') === shape);
    assert.ok(stencil('frame').toString().includes('data-description-frame-tab="true"'));
    assert.match(stencil('card').toString(), /fill="#f1e6c7"/);
    assert.equal(stencil('label').getElementsByTagName('path').length, 0);
    assert.match(svg, /Keep originals at intake/);
    const [frame, card, clerk, shelf] = layout.nodes;
    assert.ok(card.y >= frame.y + frame.headerHeight + 20);
    assert.ok(clerk.y >= frame.y + frame.headerHeight + 20);
    assert.equal(shelf.height, shelf.headerHeight + 50);
  });
}
