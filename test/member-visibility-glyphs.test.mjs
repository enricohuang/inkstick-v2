import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { applyStyleRules, diagram, parseDiagram, render, rendererNames } from '@inkstick/core';

const source = JSON.parse(await readFile(new URL('../examples/member-visibility-glyphs.json', import.meta.url), 'utf8'));

test('fields and methods share visibility shapes with distinct default fills and measured row envelopes', async () => {
  const model = parseDiagram(source);
  for (const renderer of rendererNames) {
    const { layout, svg } = await render(model, { renderer });
    const counter = layout.nodes.find(({ node }) => node.id === 'Counter');
    const [field, publicField, method, protectedMethod] = counter.compartments.flat();
    assert.deepEqual([field.glyph.shape, field.glyph.style.color, field.glyph.style.fill], ['square', 'navy', 'none']);
    assert.equal(publicField.glyph.shape, 'circle');
    assert.deepEqual([method.glyph.shape, method.glyph.style.background, method.glyph.style.fill], ['square', 'wheat', 'solid']);
    assert.deepEqual([protectedMethod.glyph.shape, protectedMethod.glyph.style.fill], ['diamond', 'cross-hatch']);
    assert.equal(field.height, 30);
    assert.equal(field.leadingWidth, 36);
    const ledger = layout.nodes.find(({ node }) => node.id === 'Ledger');
    assert.equal(ledger.compartments[0][0].text, '− sequence: Integer');
    assert.equal(ledger.compartments[0][0].glyph, undefined);
    assert.match(svg, /data-visibility-icon="private" data-member-kind="attribute" data-member-owner="Counter" data-member-key="attributes\.0"/);
    assert.equal(layout.edges.find(({ edge }) => edge.id === 'Write').edge.fromMember, 'issueCopy');
    assert.match(svg, /Retain the receipt ID/);
    assert.equal(applyStyleRules(model).nodes[0].visibilityIcons.styles.private.color, 'navy');
    assert.equal(model.nodes[0].visibilityIcons.styles, undefined);
  }
});

test('a visibility glyph occurs once on a wrapped member and preserves the source row key', async () => {
  const model = diagram('class', { visibilityIcons: { size: 24 } })
    .class('Counter', 'Tool counter', { attributes: [{ name: 'description', visibility: 'public', display: '+ a numbered receipt and the recorded description for every tool return and repair' }] })
    .build();
  const { layout } = await render(model);
  const rows = layout.nodes[0].compartments[0];
  assert.ok(rows.length > 1);
  assert.ok(rows.every(row => row.key === 'attributes.0' && row.leadingWidth === 31));
  assert.equal(rows.filter(row => row.glyph).length, 1);
});

test('Object slots and explicit Class field displays can use operation artwork without owning operations', async () => {
  const model = parseDiagram({ type: 'object', nodes: [{ id: 'Counter', kind: 'object', attributes: [
    { name: 'status', display: '+ current()', visibility: 'public' },
    { name: 'count', display: '# displayed', visibility: 'protected', displayKind: 'method' },
  ] }] });
  const { layout } = await render(model);
  assert.equal(model.nodes[0].operations.length, 0);
  assert.deepEqual(layout.nodes[0].compartments[0].map(row => row.glyph.style.fill), ['solid', 'solid']);
});
