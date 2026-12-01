import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { applyStyleRules, parseDiagram, render, rendererNames, StyleRuleSchema, StyleSelectorSchema } from '@inkstick/core';

const source = JSON.parse(await readFile(new URL('../examples/relationship-visibility-paint.json', import.meta.url), 'utf8'));

test('visibility rules match their own paint surface, with typed selectors and no lettering', () => {
  assert.ok(StyleRuleSchema.safeParse(source.styleRules[0]).success);
  assert.equal(StyleSelectorSchema.safeParse({ target: 'edge', visibility: 'private' }).success, false);
  assert.equal(StyleRuleSchema.safeParse({ selector: { target: 'visibility-icon' }, style: { text: { color: 'red' } } }).success, false);
  const model = parseDiagram(source);
  const { edges } = applyStyleRules(model);
  assert.deepEqual(edges.map(edge => edge.labelPresentation.visibilityIcons.styles.private.color), ['navy', 'teal']);
  assert.deepEqual(edges.map(edge => edge.kind), ['association', 'dependency']);
  assert.equal(model.edges[0].labelPresentation.visibilityIcons, undefined);
});

test('measured caption glyphs layer document, matched and local paint in both renderers', async () => {
  const model = parseDiagram(source);
  for (const renderer of rendererNames) {
    const { layout, svg } = await render(model, { renderer });
    const glyphs = layout.edges.map(edge => edge.labels[0].rows[0].glyph);
    assert.deepEqual(glyphs.map(glyph => glyph.style.color), ['navy', 'teal']);
    assert.deepEqual(glyphs.map(glyph => glyph.style.background), ['lightblue', 'lightblue']);
    assert.deepEqual(glyphs.map(glyph => glyph.style.fill), ['solid', 'cross-hatch']);
    assert.deepEqual(glyphs.map(glyph => glyph.envelope), [16, 18]);
    assert.equal([...svg.matchAll(/data-relationship-visibility="private"/g)].length, 2);
  }
});

test('size zero uses the printed minus even when a private paint rule matches', async () => {
  const input = structuredClone(source);
  input.edges[0].labelPresentation.visibilityIcons = { size: 0 };
  const [edge] = (await render(input)).layout.edges;
  assert.equal(edge.labels[0].rows, undefined);
  assert.equal(edge.labels[0].lines[0], '− issue receipt');
});
