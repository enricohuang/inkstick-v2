import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { SpotStyleSchema, exportXmi, render, rendererNames, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/classifier-spot-style.json', import.meta.url), 'utf8'));

test('spot styles validate their measured radius and captured font family', () => {
  const style = example.nodes[0].spotStyle;
  assert.deepEqual(SpotStyleSchema.parse(style), style);
  assert.equal(SpotStyleSchema.safeParse({ radius: -1 }).success, false);
  const checked = validateModel({ type: 'class', nodes: [
    { id: 'Audit', kind: 'class', spot: { label: 'A', color: 'orange' }, spotStyle: { text: { font: 'Unused face' } } },
  ] });
  assert.equal(checked.ok, false);
  assert.deepEqual(checked.diagnostics.map(({ code, path }) => [code, path]), [['font-unregistered', 'nodes.0.spotStyle.text.font']]);
  assert.deepEqual(exportXmi(example).model.nodes[0].spotStyle, style);
});

for (const renderer of rendererNames) {
  test(`${renderer} reserves header room for the styled ring and glyph`, async () => {
    const { svg, layout } = await render(example, { renderer, metadata: false });
    const [receipt, approval] = layout.nodes;
    assert.equal(receipt.spotMetrics.width, 45);
    assert.equal(receipt.spotMetrics.height, 45);
    assert.equal(receipt.headerHeight, 65);
    assert.equal(approval.spotMetrics.radius, 0);
    assert.ok(svg.includes('#dfe9f1'));
    assert.ok(svg.includes('data-frame-pattern="dots"'));
    const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const mark = [...doc.getElementsByTagName('g')].find(group => group.getAttribute('data-classifier-spot') === 'approval');
    assert.equal(mark.getElementsByTagName('path').length, 0);
    assert.equal(mark.textContent.trim(), 'V');
  });
}
