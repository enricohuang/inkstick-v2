import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import {
  diagram, FillStyleSchema, parseModel, render, rendererNames, renderPageFromResult, SequenceDividerOptionsSchema,
} from '@inkstick/core';

const sample = JSON.parse(await readFile(new URL('../examples/sequence-divider-paint.json', import.meta.url), 'utf8'));
const participants = [{ id: 'Desk', label: 'Desk' }, { id: 'Tray', label: 'Tray' }];
const message = { type: 'message', from: 'Desk', to: 'Tray', label: 'Verify receipt' };
const divider = (options) => ({ type: 'divider', label: 'Archive stage', ...options });
const model = (events) => ({ version: 1, type: 'sequence', participants, events });
const xml = svg => new DOMParser().parseFromString(svg, 'image/svg+xml');
const paints = svg => Array.from(xml(svg).getElementsByTagName('g'))
  .filter(node => node.getAttribute('data-event') === 'divider').map(node => node.toString());

test('divider accepts both a legacy rail swatch and the structured options object', () => {
  const rail = { color: '#315170' };
  const options = SequenceDividerOptionsSchema.parse({ labelStyle: { color: '#986323' }, bandStyle: { background: '#c4efdb' } });
  assert.equal(FillStyleSchema.safeParse({ background: '#c4efdb' }).success, true);
  assert.equal(FillStyleSchema.safeParse({ width: 2 }).success, false);
  const builder = diagram('sequence').participant('Desk').participant('Tray')
    .divider('Archive stage', rail).divider('Archive stage', options);
  assert.deepEqual(builder.build(), parseModel(model([divider({ style: rail }), divider(options)])));
});

for (const renderer of rendererNames) {
  test(`${renderer} uses distinct rail, badge and band paints without moving events`, async () => {
    const options = { renderer, metadata: false };
    const output = await render(sample, options);
    const [legacy, band] = paints(output.svg);
    assert.ok(legacy.includes('#315170') && legacy.includes('#986323') && legacy.includes('#ffeebb'));
    assert.ok(legacy.includes('stroke-dasharray="4 2 1 2"'));
    assert.ok(band.includes('#e4eef8') && band.includes('url(#'));
    assert.ok(output.svg.includes('#c4efdb') && output.svg.includes('#a2dabc'));
    const plain = await render({ ...sample, events: sample.events.map(({ style, labelStyle, bandStyle, ...event }) => event) }, options);
    assert.deepEqual(output.layout.rows.map(({ y, bounds }) => [y, bounds]), plain.layout.rows.map(({ y, bounds }) => [y, bounds]));
  });

  test(`${renderer} preserves the caption when the rail or band is cleared`, async () => {
    const options = { renderer, metadata: false };
    const legacy = await render(model([divider({ style: { color: '#315170', width: 0 } }), message]), options);
    const cleared = await render(model([divider({ bandStyle: { background: '#c4efdb', fill: 'none' } }), message]), options);
    assert.doesNotMatch(legacy.svg, /#315170/);
    assert.doesNotMatch(cleared.svg, /#c4efdb/);
    for (const drawing of [legacy, cleared]) assert.match(drawing.svg, /Archive stage/);
  });

  test(`${renderer} keeps seeded divider patterns stable on selected pages`, async () => {
    const options = { renderer, metadata: false };
    const value = { ...model([message, { type: 'page-break', title: 'Receipt' }, divider({
      bandStyle: { background: '#c4efdb', fill: 'dots' },
    }), message]), seed: 29 };
    const first = renderPageFromResult(await render(value, options), 2);
    const repeat = renderPageFromResult(await render(value, options), 2);
    const changed = renderPageFromResult(await render({ ...value, seed: 62 }, options), 2);
    const id = drawing => xml(drawing.svg).getElementsByTagName('pattern')[0].getAttribute('id');
    assert.equal(id(first), id(repeat));
    assert.notEqual(id(first), id(changed));
    assert.deepEqual(first.layout.rows.map(({ y }) => y), changed.layout.rows.map(({ y }) => y));
  });
}
