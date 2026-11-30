import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { applyStyleRules, extractDiagramMetadata, parseModel, render, resolveSpotStyle, StyleSelectorSchema, validate } from '@inkstick/core';

const source = JSON.parse(await readFile(new URL('../examples/classifier-spot-rules.json', import.meta.url), 'utf8'));

test('spot rules select the displayed mark and merge its color and inline fields', () => {
  const model = parseModel(source);
  const style = resolveSpotStyle(model, { id: 'Receipt', kind: 'class' }, 'gold',
    { text: { size: 24 }, background: 'palegreen' }, 'R');
  assert.equal(style.radius, 22);
  assert.equal(style.color, 'navy');
  assert.equal(style.background, 'palegreen');
  assert.deepEqual(style.text, { size: 24, font: 'mono', color: 'darkblue', bold: true });
  const plain = resolveSpotStyle(model, { id: 'Receipt', kind: 'class' }, 'gold', undefined, 'A');
  assert.equal(plain.radius, 12);
  assert.equal(plain.background, 'gold');
  assert.equal(StyleSelectorSchema.safeParse({ target: 'node', spotLabel: 'R' }).success, false);
  assert.equal(StyleSelectorSchema.safeParse({ target: 'spot', spotLabel: 'RR' }).success, false);
  assert.equal(validate({ ...source, styleRules: [{ selector: { target: 'node' }, style: { radius: 4 } }] }).ok, false);
});

test('classifier mark styles reserve measured room and preserve canonical metadata', async () => {
  const model = parseModel(source);
  const projected = applyStyleRules(model);
  assert.deepEqual(projected.nodes.map(node => node.spotStyle.radius), [22, 0]);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg, layout } = await render(model, { renderer, metadata: true });
    const [receipt, archive] = layout.nodes;
    assert.equal(receipt.spotMetrics.radius, 22);
    assert.equal(receipt.spotMetrics.reserve, 54);
    assert.equal(archive.spotMetrics.radius, 0);
    assert.match(svg, /data-classifier-spot="Receipt" data-spot-label="R"/);
    assert.deepEqual(extractDiagramMetadata(svg).model, model);
  }
});

test('Sequence participant rules use the same paint and measured lettering in each footbox', async () => {
  const model = parseModel({ type: 'sequence',
    participants: [{ id: 'Desk', spot: { label: 'D', color: 'gold' } }, { id: 'Vault' }],
    events: [{ type: 'message', from: 'Desk', to: 'Vault', label: 'File receipt' }],
    styleRules: [
      { selector: { target: 'spot', diagram: 'class' }, style: { radius: 34 } },
      { selector: { target: 'spot', id: 'Desk', spotLabel: 'D' }, style: { radius: 16, text: { size: 18, color: 'darkblue' } } },
    ] });
  assert.equal(applyStyleRules(model).participants[0].spotStyle.radius, 16);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg, layout } = await render(model, { renderer });
    assert.equal(layout.lifelines[0].spotMetrics.radius, 16);
    assert.equal(layout.lifelines[1].spotMetrics, undefined);
    assert.ok((svg.match(/>D<\/text>/g) ?? []).length >= 2);
    assert.deepEqual(layout.rows.filter(row => row.event.type === 'message').map(({ event }) => [event.from, event.to]),
      [['Desk', 'Vault']]);
  }
});
