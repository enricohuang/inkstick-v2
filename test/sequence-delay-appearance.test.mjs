import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, parseModel, render, renderText, rendererNames } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/sequence-delay-appearance.json', import.meta.url), 'utf8'));
const [send, delay, reply] = example.events;
const model = (event, fields = {}) => ({ ...example, events: [send, event, reply], ...fields });
const groups = ({ svg }, field, value) => Array.from(new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName('g'))
  .filter(node => node.getAttribute(field) === value);
const glyphs = (drawing) => Array.from(groups(drawing, 'data-event', 'delay')[0].getElementsByTagName('text'))
  .filter(node => node.getAttribute('aria-hidden') !== 'true');
const left = node => Number(/translate\(([-.0-9]+)/.exec(node.getAttribute('transform'))[1]);

test('the delay builder authoring style validates against the versioned model', () => {
  const built = diagram('sequence', { seed: example.seed }).participant('Desk').participant('Tray')
    .message('Desk', 'Tray', send.label).delay(delay.label, delay.style).message('Tray', 'Desk', reply.label, { kind: 'reply' }).build();
  assert.deepEqual(built, parseModel({ ...example, participants: example.participants.map(row => ({ ...row, label: row.id })) }));
});

for (const renderer of rendererNames) {
  test(`${renderer} measures chosen caption typography while painting independent pause strokes`, async () => {
    const view = await render(example, { renderer });
    const row = view.layout.rows[1], text = glyphs(view);
    assert.equal(row.delayEnd - row.y, 88);
    assert.deepEqual(text.map(node => node.textContent), ['Wait for authorization', 'Retain the signed copy']);
    assert.ok(text.every(node => node.getAttribute('font-family') === 'Inkstick Mono'
      && node.getAttribute('font-size') === '22' && node.getAttribute('fill') === '#163e61'));
    assert.equal(left(text[0]), left(text[1]));
    for (const group of groups(view, 'data-lifeline-segment', 'delay')) {
      const paths = Array.from(group.getElementsByTagName('path'));
      assert.ok(paths.every(path => path.getAttribute('stroke') === '#286580' && path.getAttribute('stroke-width') === '3'
        && path.getAttribute('stroke-dasharray') === '7 2 4 1'));
    }
  });

  test(`${renderer} uses the page color for contrast and the caption halo`, async () => {
    const event = { ...delay, style: { text: { color: { kind: 'conditional-color', light: '#163e61', dark: '#f1eabd' } } } };
    const view = await render(model(event, { pageStyle: { background: '#141a25' } }), { renderer });
    assert.ok(glyphs(view).every(node => node.getAttribute('fill') === '#f1eabd' && node.getAttribute('stroke') === '#141a25'));
  });

  test(`${renderer} can clear the paused stroke without changing delay placement`, async () => {
    const options = { renderer };
    const ordinary = await render(example, options);
    const hidden = await render(model({ ...delay, style: { ...delay.style, width: 0 } }), options);
    assert.equal(groups(hidden, 'data-lifeline-segment', 'delay').length, 0);
    assert.deepEqual(hidden.layout.rows.map(row => row.y), ordinary.layout.rows.map(row => row.y));
    assert.deepEqual(glyphs(hidden).map(node => node.textContent), glyphs(ordinary).map(node => node.textContent));
  });
}

test('terminal export preserves the caption text under visual style changes', async () => {
  const { text } = await renderText(example);
  assert.match(text, /Wait for authorization/);
  assert.match(text, /Retain the signed copy/);
});
