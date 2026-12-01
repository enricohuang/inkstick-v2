import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { diagram, exportXmi, parseDiagram, RelationshipLabelPresentationSchema, render, rendererNames } from '@inkstick/core';

const source = JSON.parse(await readFile(new URL('../examples/relationship-label-visibility.json', import.meta.url), 'utf8'));

test('relationship visibility glyphs reserve their measured space once across wrapped rows', async () => {
  const model = parseDiagram(source);
  for (const renderer of rendererNames) {
    const { svg, layout } = await render(model, { renderer });
    const primary = layout.edges.find(({ edge }) => edge.id === 'Inventory').labels[0];
    const glyph = primary.rows[0].glyph;
    assert.equal(glyph.shape, 'diamond');
    assert.equal(glyph.style.background, 'gold');
    assert.equal(glyph.style.fill, 'cross-hatch');
    assert.ok(primary.height >= primary.rows.reduce((height, row) => height + row.height, 0));
    assert.equal(primary.rows.filter(row => row.glyph).length, 1);
    assert.match(svg, /data-relationship-visibility="protected"/);
    assert.match(svg, /data-label-direction="target"/);
    const plain = layout.edges.find(({ edge }) => edge.id === 'Receipt').labels[0];
    assert.equal(plain.rows, undefined);
    assert.equal(plain.lines[0], '+ read receipt');
  }
});

test('a size-zero Transition keeps the visibility text in the measured caption only', async () => {
  const labelPresentation = RelationshipLabelPresentationSchema.parse({ visibility: 'public', visibilityIcons: { size: 0 } });
  const state = diagram('state').state('Ready').state('Filed').connect('Ready', 'Filed', 'transition', {
    trigger: 'archive', label: 'the receipt', guard: 'signed', effect: 'file()', labelPresentation,
  }).build();
  const { layout } = await render(state);
  assert.equal(layout.edges[0].labels[0].lines.join(' '), 'archive + the receipt [signed] / file()');
  assert.equal(state.edges[0].label, 'the receipt');
});

test('caption visibility changes compatibility metadata while preserving UML relationship export', () => {
  const plain = structuredClone(source);
  for (const edge of plain.edges) delete edge.labelPresentation;
  const withoutInkstickTags = xml => xml.replace(/^\s*<UML:TaggedValue tag="inkstick" .*\/\>$/gm, '');
  const decorated = exportXmi(source).xml;
  assert.match(decorated, /&quot;labelPresentation&quot;/);
  assert.match(decorated, /<UML:Association\.connection>/);
  assert.equal(withoutInkstickTags(decorated), withoutInkstickTags(exportXmi(plain).xml));
});
