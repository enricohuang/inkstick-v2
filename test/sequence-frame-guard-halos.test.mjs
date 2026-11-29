import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { render, renderPageFromResult, renderText, rendererNames } from '@inkstick/core';

const sample = JSON.parse(await readFile(new URL('../examples/sequence-frame-guard-halos.json', import.meta.url), 'utf8'));
const participants = [{ id: 'Desk' }, { id: 'Tray' }];
const message = { type: 'message', from: 'Desk', to: 'Tray', label: 'Verify receipt' };
const alt = (operands, style) => ({ type: 'fragment', operator: 'alt', style, operands });
const guard = (guard, style, events = [message]) => ({ guard, style, events });
const model = (events, fields = {}) => ({ version: 1, type: 'sequence', participants, events, ...fields });
const xml = svg => new DOMParser().parseFromString(svg, 'image/svg+xml');
const halos = source => Array.from(xml(source).getElementsByTagName('g'))
  .filter(group => group.hasAttribute('data-sequence-fragment'))
  .flatMap(group => Array.from(group.getElementsByTagName('text')))
  .filter(text => text.getAttribute('stroke-width') === '6');
const paints = source => halos(source).map(node => [node.textContent, node.getAttribute('stroke'), node.getAttribute('paint-order')]);

for (const renderer of rendererNames) {
  test(`${renderer} paints guard text against its band, frame or sheet`, async () => {
    const view = await render(model([alt([
      guard('Ready', { background: '#ceeafa' }),
      guard('Verify', { fill: 'none' }),
      guard('Wait', { background: '#44556600' }),
    ], { background: '#e3edf4' })], { pageStyle: { background: '#fff8e8' } }), { renderer });
    assert.deepEqual(paints(view.svg), [
      ['[Ready]', '#ceeafa', 'stroke fill'],
      ['[Verify]', '#e3edf4', 'stroke fill'],
      ['[Wait]', '#fff8e8', 'stroke fill'],
    ]);
    assert.doesNotMatch(view.svg, /data-operand-fill="0:1"/);
  });

  test(`${renderer} keeps rich guards and gradients selectable in the runnable diagram`, async () => {
    const view = await render(sample, { renderer });
    const nodes = halos(view.svg);
    const bold = nodes.find(node => node.textContent === 'Ready to archive');
    assert.equal(bold.getAttribute('stroke'), '#ceeafa');
    const section = nodes.find(node => node.textContent === '[Receipt storage]');
    const id = section.getAttribute('stroke').match(/^url\(#(.+)\)$/)[1];
    const gradient = xml(view.svg).getElementById(id);
    assert.deepEqual(Array.from(gradient.getElementsByTagName('stop'), stop => stop.getAttribute('stop-color')), ['#d7eedc', '#faf1ce']);
  });

  test(`${renderer} puts opening and later guard halos on their own logical pages`, async () => {
    const value = model([alt([
      guard('Ready', { background: '#ceeafa' }, [message, { type: 'page-break', title: 'Then' }, message]),
      guard('Wait', { background: '#e3edf4' }),
    ])]);
    const output = await render(value, { renderer });
    assert.deepEqual(halos(renderPageFromResult(output, 1).svg).map(node => node.textContent), ['[Ready]']);
    assert.deepEqual(halos(renderPageFromResult(output, 2).svg).map(node => node.textContent), ['[Wait]']);
  });
}

test('terminal projection preserves each guard and section label', async () => {
  const view = await renderText(sample);
  for (const label of ['Ready to archive', 'Awaiting a signature', 'Receipt storage'])
    assert.match(view.text, new RegExp(label));
});
