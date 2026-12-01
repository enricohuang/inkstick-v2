import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { render, StyleRuleSchema, StyleSelectorSchema, validate } from '@inkstick/core';

const fixture = JSON.parse(await readFile(new URL('../examples/styled-inline-edge-captions.json', import.meta.url)));

test('placement selectors choose the measured and drawn caption style in both renderers', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout, svg } = await render(fixture, { renderer });
    const [submit, accept] = layout.edges;
    assert.deepEqual(submit.edge.style.text, { size: 21, color: 'navy' });
    assert.deepEqual(accept.edge.style.text, { size: 16, color: 'darkgreen' });
    assert.equal(submit.edge.style.color, 'slategray');
    assert.equal(submit.labels[0].inlineNode, true);
    assert.equal(accept.labels[0].inlineNode, undefined);
    assert.ok(svg.includes('font-size="21"') && svg.includes('fill="#000080"'));
    assert.ok(svg.includes('font-size="16"') && svg.includes('fill="#006400"'));
  }
});

test('explicit edge text wins and caption-placement selectors belong to graph edges', async () => {
  const input = { ...fixture, edges: fixture.edges.map((edge, index) => index === 0
    ? { ...edge, style: { text: { color: 'rebeccapurple' } } } : edge) };
  const { layout } = await render(input);
  assert.deepEqual(layout.edges[0].edge.style.text, { size: 21, color: 'rebeccapurple' });

  const invalid = validate({ ...fixture, styleRules: [{
    selector: { target: 'node-header', labelPlacement: 'node' }, style: { text: { size: 18 } },
  }] });
  assert.equal(invalid.ok, false);
});

test('the exported selector preserves placement and the complete rule checks its role', () => {
  for (const labelPlacement of ['adjacent', 'node']) {
    const selector = { target: 'edge', diagram: 'state', labelPlacement };
    assert.deepEqual(StyleSelectorSchema.parse(selector), selector);
    assert.deepEqual(StyleRuleSchema.parse({ selector, style: { text: { size: 19 } } }).selector, selector);
  }
  const nonEdge = { target: 'node-header', labelPlacement: 'node' };
  assert.equal(StyleSelectorSchema.safeParse(nonEdge).success, true);
  assert.equal(StyleRuleSchema.safeParse({ selector: nonEdge, style: { text: { size: 19 } } }).success, false);
  assert.equal(StyleSelectorSchema.safeParse({ target: 'edge', labelPlacement: 'inline' }).success, false);
});
