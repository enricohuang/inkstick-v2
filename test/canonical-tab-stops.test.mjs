import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { extractDiagramMetadata, render, rendererNames, TextStyleSchema } from '@inkstick/core';

const sample = JSON.parse(await readFile(new URL('../examples/canonical-tab-stops.json', import.meta.url), 'utf8'));
const rows = svg => Array.from(new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName('text'));
const xPosition = row => {
  let position = Number(row.getAttribute('x'));
  for (let part = row; part?.nodeType === 1; part = part.parentNode) {
    const translation = /^translate\(([-+\d.eE]+)(?:[ ,)]|$)/.exec(part.getAttribute('transform'));
    if (translation) position += Number(translation[1]);
  }
  return position;
};
const advance = (svg, start, end) => {
  const text = rows(svg);
  return xPosition(text.find(row => row.textContent === end)) - xPosition(text.find(row => row.textContent === start));
};

test('font-matched tab stops set each row advance and retain selectable glyphs', async () => {
  for (const renderer of rendererNames) {
    const drawing = await render(sample, { renderer, metadata: true });
    const original = extractDiagramMetadata(drawing.svg).model;
    assert.equal(original.nodes[0].label, '**Bay**\tCargo');
    assert.equal(original.nodes[0].headerTextStyle.tabSize, 4);
    const heading = advance(drawing.svg, 'Bay', 'Cargo');
    const receipt = advance(drawing.svg, 'Seal', 'Receipt');
    assert.ok(heading > 0);
    assert.ok(Math.abs(2 * heading - receipt) < 1e-6);
    assert.ok(Math.abs(advance(drawing.svg, 'Stage', 'Count') - advance(drawing.svg, 'Load', '24')) < 1e-6);
    assert.deepEqual(drawing.layout.edges.map(row => [row.edge.from, row.edge.to]), [['Loading', 'Receipt']]);
    assert.ok(rows(drawing.svg).every(row => !row.textContent.includes('\t')));
  }
});

test('omission uses the eight-space default and invalid sizes fail validation', async () => {
  const source = { type: 'class', nodes: [{ id: 'Bay', label: 'A\tB', kind: 'class', headerTextStyle: { font: 'mono' } }] };
  const explicit = size => ({ ...source, nodes: [{ ...source.nodes[0], headerTextStyle: { font: 'mono', tabSize: size } }] });
  for (const renderer of rendererNames) {
    const [base, eight, two] = await Promise.all([source, explicit(8), explicit(2)].map(input => render(input, { renderer })));
    assert.equal(base.svg, eight.svg);
    assert.ok(Math.abs(advance(base.svg, 'A', 'B') - 4 * advance(two.svg, 'A', 'B')) < 1e-6);
  }
  for (const tabSize of [0, -1, 2.5, Number.MAX_SAFE_INTEGER, '4']) assert.equal(TextStyleSchema.safeParse({ tabSize }).success, false);
});
