import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { associationEndNotations, AssociationEndNotationSchema, exportXmi, render, rendererNames, validateModel } from '@inkstick/core';

const model = JSON.parse(await readFile(new URL('../examples/graph-extended-ends.json', import.meta.url), 'utf8'));
const edgeGroup = (svg, id) => Array.from(new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName('g'))
  .find(node => node.getAttribute('data-edge') === id);

for (const renderer of rendererNames) {
  test(`${renderer} draws square, round, crow-foot, barred and half-arrow endpoint glyphs`, async () => {
    const drawing = await render(model, { renderer, metadata: false });
    const expected = [
      ['intake', 'square', 'crow-foot', 5],
      ['handoff', 'encircled-plus', 'circle-filled', 7],
      ['record', 'triangle-bar', 'half-open-counterclockwise', 6],
      ['release', 'none', 'half-open-clockwise', 2],
    ];
    for (const [id, source, target, paths] of expected) {
      const edge = edgeGroup(drawing.svg, id);
      assert.equal(edge.getAttribute('data-source-marker'), source);
      assert.equal(edge.getAttribute('data-target-marker'), target);
      assert.equal(edge.getElementsByTagName('path').length, paths);
    }
    const handoff = edgeGroup(drawing.svg, 'handoff');
    assert.match(handoff.toString(), /fill="#7652a1"/);
    assert.match(handoff.toString(), /stroke="#358367"/);
  });
}

for (const direction of ['right', 'down', 'left', 'up']) {
  test(`half-arrow wings follow the ${direction} route in each tip's local frame`, async () => {
    const edge = {
      ...model.edges[0], label: undefined, style: { roughness: 0 },
      endNotation: { source: 'half-arrow-clockwise', target: 'half-arrow-counterclockwise' },
    };
    const drawing = await render({ ...model, direction, nodes: model.nodes.slice(0, 2), edges: [edge] }, { metadata: false });
    const route = drawing.layout.edges[0].points;
    const [source, target] = [route[0], route.at(-1)];
    const paths = edgeGroup(drawing.svg, edge.id).getElementsByTagName('path');
    const startAt = path => /^M(-?[\d.]+)\s+(-?[\d.]+)/.exec(path.getAttribute('d')).slice(1).map(Number);
    const [runX, runY] = { right: [12, 0], down: [0, 12], left: [-12, 0], up: [0, -12] }[direction];
    const wingX = -runY * 7 / 12, wingY = runX * 7 / 12;
    assert.deepEqual(startAt(paths[0]), [source.x, source.y]);
    assert.deepEqual(startAt(paths[1]), [source.x + runX + wingX, source.y + runY + wingY]);
    assert.deepEqual(startAt(paths[2]), [target.x - runX + wingX, target.y - runY + wingY]);
  });
}

test('the exported end catalogue and schema describe the same supported set', () => {
  assert.equal(associationEndNotations.length, 14);
  assert.equal(new Set(associationEndNotations).size, associationEndNotations.length);
  for (const name of associationEndNotations) {
    assert.deepEqual(AssociationEndNotationSchema.parse({ target: name }), { target: name });
  }
  const xmi = exportXmi(model);
  assert.equal(xmi.relationshipCount, 0);
  assert.deepEqual(xmi.model.edges.map(edge => edge.endNotation), model.edges.map(edge => edge.endNotation));
});

test('Activity permits half arrow views on flows and keeps other shapes diagnostic', () => {
  const activity = {
    version: 1, type: 'activity',
    nodes: [{ id: 'A', kind: 'action' }, { id: 'B', kind: 'action' }],
    edges: [{ from: 'A', to: 'B', kind: 'control-flow', endNotation: { target: 'half-arrow-clockwise' } }],
  };
  assert.equal(validateModel(activity).ok, true);
  activity.edges[0].endNotation.target = 'square';
  const invalid = validateModel(activity);
  assert.equal(invalid.ok, false);
  assert.equal(invalid.diagnostics[0].code, 'end-notation-owner');
});
