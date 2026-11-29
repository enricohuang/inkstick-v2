import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { exportXmi, render, rendererNames, validateModel } from '@inkstick/core';

const model = JSON.parse(await readFile(new URL('../examples/graph-named-ends.json', import.meta.url), 'utf8'));
const groups = svg => Array.from(new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName('g'));
const edgeGroup = (svg, id) => groups(svg).find(node => node.getAttribute('data-edge') === id);

for (const renderer of rendererNames) {
  test(`${renderer} keeps independently named and painted endpoint glyphs on their written ends`, async () => {
    const drawing = await render(model, { renderer, metadata: false });
    const checks = [
      ['ownership-view', 'diamond', 'triangle', 5],
      ['review-view', 'non-navigable', 'triangle-dots', 10],
      ['copy-view', 'arrow-filled', 'arrow-notched', 5],
    ];
    for (const [id, source, target, paths] of checks) {
      const edge = edgeGroup(drawing.svg, id);
      assert.equal(edge.getAttribute('data-source-marker'), source);
      assert.equal(edge.getAttribute('data-target-marker'), target);
      assert.equal(edge.getElementsByTagName('path').length, paths);
    }
    assert.equal(drawing.layout.edges[0].edge.from, 'Desk');
    assert.equal(drawing.layout.edges[0].edge.to, 'Ledger');
    assert.match(edgeGroup(drawing.svg, 'ownership-view').toString(), /stroke="#6f48a2"/);
    assert.match(edgeGroup(drawing.svg, 'copy-view').toString(), /url\(#inkstick-gradient-/);
  });
}

test('an explicit glyph wins at its end and keeps navigation on the other side', async () => {
  const original = model.edges[0];
  const edge = { ...original, endNotation: { source: 'generalization' }, navigation: 'both' };
  const drawing = await render({ ...model, edges: [edge] }, { metadata: false });
  const group = edgeGroup(drawing.svg, edge.id);
  assert.equal(group.getAttribute('data-source-marker'), 'triangle');
  assert.equal(group.getAttribute('data-target-marker'), 'open');
  const hidden = await render({ ...model, edges: [{ ...edge, style: { headColor: 'none' } }] }, { metadata: false });
  assert.equal(edgeGroup(hidden.svg, edge.id).getElementsByTagName('path').length, 1);
});

test('semantic relationship owners and drawing XMI retain their separate fields', () => {
  const original = model.edges[0];
  const invalid = validateModel({ ...model, edges: [{ ...original, kind: 'dependency' }] });
  assert.equal(invalid.ok, false);
  assert.equal(invalid.diagnostics[0].code, 'end-notation-owner');
  assert.equal(invalid.diagnostics[0].path, 'edges.0.endNotation');
  const xmi = exportXmi(model);
  assert.deepEqual(xmi.model.edges.map(edge => edge.endNotation), model.edges.map(edge => edge.endNotation));
  assert.equal(xmi.relationshipCount, 0);
});
