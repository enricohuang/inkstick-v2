import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, diagram, parseModel, parseSequenceText, render, renderPageFromResult, renderText, rendererNames } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/sequence-divider-typography.json', import.meta.url), 'utf8'));
const participants = [{ id: 'Desk' }, { id: 'Tray' }];
const message = { type: 'message', from: 'Desk', to: 'Tray', label: 'Verify receipt' };
const divider = (label, text, labelStyle) => ({ type: 'divider', label, style: { text }, ...(labelStyle && { labelStyle }) });
const model = (event, fields = {}) => ({ version: 1, type: 'sequence', participants, events: [event, message], ...fields });
const source = (...lines) => lines.join('\n') + '\n';
const dividers = ({ svg }) => Array.from(new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName('g'))
  .filter(node => node.getAttribute('data-event') === 'divider');
const glyphs = node => Array.from(node.getElementsByTagName('text'));
const left = node => Number(/translate\(([-.0-9]+)/.exec(node.getAttribute('transform'))?.[1]);

test('divider typography can be authored directly or with an independent badge', () => {
  const text = { size: 22, font: 'mono', weight: 700 };
  const labelStyle = { background: '#101522', width: 0 };
  const authored = diagram('sequence').participant('Desk').participant('Tray')
    .divider('Archive receipt', { text }).divider('Confirm archive', { style: { text }, labelStyle }).build();
  assert.deepEqual(authored, parseModel({
    version: 1, type: 'sequence', participants: participants.map(p => ({ ...p, label: p.id })),
    events: [divider('Archive receipt', text), divider('Confirm archive', text, labelStyle)],
  }));
});

test('a compact divider takes the final alignment control and retains its physical location', () => {
  const line = String.raw`  == Archive\lSigned\rDate filed ==`;
  const input = source('participant Desk', 'participant Tray', line, 'Desk -> Tray: Verify');
  const result = compileText(input, { sourceName: 'stages.ink' });
  assert.ok(result.ok);
  assert.deepEqual(result.input.events[0], divider('Archive\nSigned\rDate filed', { alignment: 'right' }));
  assert.deepEqual(result.sourceMap['events.0.style.text.alignment'], {
    line: 3, column: line.indexOf(String.raw`\r`) + 1, file: 'stages.ink',
  });
});

for (const renderer of rendererNames) {
  test(`${renderer} uses the chosen face to measure and draw the runnable divider badges`, async () => {
    const result = await render(example, { renderer });
    const [firstBadge, secondBadge] = dividers(result);
    const [firstRow, secondRow] = result.layout.rows.filter(row => row.event.type === 'divider');
    const first = glyphs(firstBadge);
    assert.deepEqual(firstRow.lines, ['Archive signed receipts', 'Record the filing date']);
    assert.equal(firstRow.bounds.height, 64);
    assert.ok(first.every(node => node.getAttribute('font-family') === 'Inkstick Mono'
      && node.getAttribute('font-size') === '22' && node.getAttribute('stroke-width') === '0.99'
      && node.getAttribute('fill') === '#ffeeac'));
    assert.ok(first.every(node => left(node) === firstRow.bounds.x + 6));
    assert.deepEqual(glyphs(secondBadge).map(node => [node.textContent, node.getAttribute('font-size')]),
      [['Return the ', '16'], ['original', '25']]);
    assert.ok(secondRow.bounds.height > 26);
  });

  test(`${renderer} wraps in the selected face before reserving the divider row`, async () => {
    const styled = divider('Archive signed receipts', { size: 24, wrapWidth: 110 });
    const [row, send] = (await render(model(styled), { renderer })).layout.rows;
    assert.deepEqual(row.lines, ['Archive', 'signed', 'receipts']);
    assert.ok(row.bounds.width <= 122);
    assert.equal(row.bounds.height, 105);
    assert.equal(send.y - row.y, row.bounds.height + 40);
  });

  test(`${renderer} leaves no visible ink at size zero`, async () => {
    const result = await render(model(divider('Hidden caption', { size: 0 })), { renderer });
    assert.equal(result.layout.rows[0].bounds.width, 12);
    assert.equal(glyphs(dividers(result)[0]).length, 0);
  });

  test(`${renderer} can use page color for a dark divider badge`, async () => {
    const event = divider('Archive stage', {
      color: { kind: 'conditional-color', light: '#164469', dark: '#ffeeac' }, contrastBackground: 'page',
    }, { background: '#101522' });
    const [badge] = dividers(await render(model(event), { renderer }));
    assert.equal(glyphs(badge)[0].getAttribute('fill'), '#164469');
  });

  test(`${renderer} preserves compact caption alignment on a selected logical page`, async () => {
    const text = source('Desk -> Tray: Verify receipt', 'newpage Archive',
      String.raw`== Archive\lRetain the signed copy ==`, 'Tray --> Desk: File receipt');
    const options = { renderer, metadata: false };
    const result = await render(text, options);
    assert.equal(result.svg, (await render(parseSequenceText(text), options)).svg);
    const page = renderPageFromResult(result, 2);
    const [badge] = dividers(page);
    assert.equal(left(glyphs(badge)[0]), left(glyphs(badge)[1]));
    assert.deepEqual(page.layout.rows[0].lines, ['Archive', 'Retain the signed copy']);
  });
}

test('terminal output keeps divider captions readable with visual typography applied', async () => {
  const result = await renderText(example);
  assert.match(result.text, /Archive signed receipts/);
  assert.match(result.text, /Record the filing date/);
  assert.match(result.text, /Return the original/);
});
