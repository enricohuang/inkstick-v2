import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { StyleRuleSchema, extractDiagramMetadata, render, rendererNames, validate } from '@inkstick/core';

const sample = JSON.parse(readFileSync(new URL('../examples/description-shape-selectors.json', import.meta.url), 'utf8'));
const glyphs = svg => Array.from(new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName('text'));
const byText = (rows, text) => rows.find(node => node.textContent === text);

test('description selectors preserve valid silhouettes and report unknown spellings', () => {
  assert.equal(StyleRuleSchema.safeParse(sample.styleRules[0]).success, true);
  assert.equal(StyleRuleSchema.safeParse({ ...sample.styleRules[0],
    selector: { target: 'node-header', descriptionShape: 'checkout-desk' },
  }).success, false);
});

for (const renderer of rendererNames) {
  test(renderer + ' matches visual silhouettes independently of the common graph kind', async () => {
    const result = await render(sample, { renderer, metadata: true });
    assert.deepEqual(extractDiagramMetadata(result.svg).model, validate(sample).diagram);
    const rows = glyphs(result.svg), queue = byText(rows, 'Release queue'), storage = byText(rows, 'Packing bay');
    assert.equal(queue.getAttribute('font-family'), 'Inkstick Mono');
    assert.equal(queue.getAttribute('font-size'), '25');
    assert.equal(queue.getAttribute('fill'), '#28546d');
    assert.equal(storage.getAttribute('font-size'), '18');
    assert.equal(storage.getAttribute('fill'), '#586676');
    assert.deepEqual(result.layout.nodes.map(({ node }) => node.kind), ['group', 'group']);
  });

  test(renderer + ' composes shape and theme scopes without changing annotation ink', async () => {
    const styled = { ...sample, colorScheme: 'dark', styleRules: [...sample.styleRules, {
      selector: { target: 'node-header', descriptionShape: 'queue' }, colorScheme: 'dark',
      style: { text: { color: '#efbf97' } },
    }, {
      selector: { target: 'title', descriptionShape: 'queue' }, style: { text: { color: '#d01586' } },
    }] };
    const { svg } = await render(styled, { renderer });
    const rows = glyphs(svg);
    assert.equal(byText(rows, 'Release queue').getAttribute('fill'), '#efbf97');
    assert.notEqual(byText(rows, 'Export staging').getAttribute('fill'), '#d01586');
  });
}
