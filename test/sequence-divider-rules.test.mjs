import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { render, renderPageFromResult, renderText, rendererNames, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/sequence-divider-rules.json', import.meta.url), 'utf8'));
const palette = { text: '#164469', override: '#651c24', rail: '#18799b', badge: '#e4eef8', band: '#e6e6aa' };
const event = { type: 'divider', label: 'Archive signed receipts' };
const message = { type: 'message', from: 'Desk', to: 'Tray', label: 'Verify receipt' };
const rule = (target, style, selector = {}) => ({ selector: { target, ...selector }, style });
const model = (styleRules, divider = event) => ({ version: 1, type: 'sequence', participants: example.participants,
  styleRules, events: [message, divider, message] });
const badges = ({ svg }) => Array.from(new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName('g'))
  .filter(node => node.getAttribute('data-event') === 'divider');

test('the divider badge and band rule schemas accept only their own paint properties', () => {
  assert.equal(validateModel(model([rule('divider-frame', { text: { size: 22 } })])).ok, false);
  assert.equal(validateModel(model([rule('divider-fill', { color: palette.rail })])).ok, false);
  assert.equal(validateModel(model([rule('divider-frame', { color: palette.rail }),
    rule('divider-fill', { background: palette.band })])).ok, true);
});

test('divider rules respect family and selectors with no matching subject', async () => {
  const rules = [rule('divider', { color: palette.rail }, { diagram: 'class' }),
    rule('divider', { color: palette.rail }, { kind: 'divider' }),
    rule('divider', { color: palette.rail }, { id: 'Desk' }),
    rule('divider-frame', { background: palette.badge }, { stereotype: 'archive' })];
  const result = await render(model(rules));
  const row = result.layout.rows[1];
  assert.deepEqual(row.event, event);
  assert.ok(!badges(result)[0].toString().includes(palette.rail));
});

test('a later rail dash and numeric weight replace earlier alternatives', async () => {
  const rules = [rule('divider', { line: 'dotted', text: { bold: true } }),
    rule('divider', { dash: [7, 1, 4, 2], text: { weight: 800 } })];
  const { layout, svg } = await render(model(rules), { metadata: false });
  assert.equal(layout.rows[1].event.style.line, undefined);
  assert.deepEqual(layout.rows[1].event.style.text, { weight: 800 });
  assert.ok(svg.includes('stroke-dasharray="7 1 4 2"'));
});

test('a general typography rule competes with a divider caption rule in the requested order', async () => {
  const rules = [rule('divider', { text: { color: palette.text, size: 22 } }),
    rule('element', { text: { color: palette.override } })];
  const first = await render(model(rules));
  assert.deepEqual(first.layout.rows[1].event.style.text, { color: palette.text, size: 22 });
  const sourceOrder = rules.map(({ selector, style }) => ({ selector: { ...selector, cascade: 'source-order' }, style }));
  const second = await render(model(sourceOrder));
  assert.deepEqual(second.layout.rows[1].event.style.text, { color: palette.override, size: 22 });
});

for (const renderer of rendererNames) {
  test(`${renderer} applies the shared divider rules and inline fields to the example`, async () => {
    const result = await render(example, { renderer });
    const [first, second] = badges(result).map(node => node.toString());
    for (const paint of [palette.rail, palette.badge, palette.text]) assert.ok(first.includes(paint));
    for (const paint of [palette.band, '#f7eccf', palette.text]) assert.ok(second.includes(paint));
    assert.ok(!second.includes(palette.rail));
    assert.match(first, /font-size="20"/);
    assert.match(second, /font-size="17"/);
    assert.equal(example.events[0].style, undefined);
  });

  test(`${renderer} keeps an empty badge rule and a clear band on the selected page`, async () => {
    const styleRules = [rule('divider', { color: palette.rail }), rule('divider-frame', {}), rule('divider-fill', { fill: 'none' })];
    const input = { ...model(styleRules), events: [message, { type: 'page-break', title: 'Archive' }, event, message] };
    const second = renderPageFromResult(await render(input, { renderer }), 2);
    assert.deepEqual(second.layout.rows[0].event.labelStyle, {});
    assert.deepEqual(second.layout.rows[0].event.bandStyle, { fill: 'none' });
    assert.ok(!badges(second)[0].toString().includes(palette.rail));
  });
}

test('terminal rendering keeps the divider captions with inherited font and paint rules', async () => {
  const { text } = await renderText(example);
  assert.match(text, /Receive the signed receipt/);
  assert.match(text, /Store the signed receipt/);
});
