import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, parseModel, render, renderPageFromResult, renderText, rendererNames } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/sequence-duration-appearance.json', import.meta.url), 'utf8'));
const [request, page, reply, duration] = example.events;
const makeModel = (style, label = duration.label, extra = {}) => ({
  ...example, events: [request, reply, { ...duration, label, style }], ...extra,
});
const nodes = (root, tag) => Array.from(root.getElementsByTagName(tag));
const interval = ({ svg }) => nodes(new DOMParser().parseFromString(svg, 'image/svg+xml'), 'g')
  .find(group => group.getAttribute('data-duration') === 'request:signed');
const glyphs = view => nodes(interval(view), 'text').filter(node => node.getAttribute('aria-hidden') !== 'true');
const left = node => Number(/translate\(([-.0-9]+)/.exec(node.getAttribute('transform'))[1]);

test('the duration builder retains scalar style and caption options', () => {
  const built = diagram('sequence', { seed: example.seed }).participant('Desk').participant('Tray')
    .message('Desk', 'Tray', request.label, { anchor: request.anchor }).pageBreak(page.title)
    .message('Tray', 'Desk', reply.label, { anchor: reply.anchor, kind: 'reply' })
    .duration('request', 'signed', duration.label, duration.style).build();
  assert.deepEqual(built, parseModel({ ...example, participants: example.participants.map(row => ({ ...row, label: row.id })) }));
});

for (const renderer of rendererNames) {
  test(`${renderer} measures right-aligned captions and retains the authored interval stroke on both pages`, async () => {
    const whole = await render(example, { renderer });
    for (const view of [whole, renderPageFromResult(whole, 1), renderPageFromResult(whole, 2)]) {
      const measured = view.layout.durations[0];
      const text = glyphs(view);
      assert.deepEqual(text.map(node => node.textContent), ['Check authorization', 'File the signed receipt']);
      assert.ok(text.every(node => node.getAttribute('font-family') === 'Inkstick Mono'
        && node.getAttribute('font-size') === '20' && node.getAttribute('fill') === '#163e61'));
      assert.ok(left(text[0]) > left(text[1]));
      assert.equal(left(text[1]), measured.x + 12);
      const paths = nodes(interval(view), 'path');
      assert.ok(paths.length >= 4);
      assert.ok(paths.every(path => path.getAttribute('stroke') === '#286580'
        && path.getAttribute('stroke-width') === '3' && path.getAttribute('stroke-dasharray') === '7 2 4 1'));
    }
  });

  test(`${renderer} selects its named pattern while keeping an explicit pen width`, async () => {
    const view = await render(makeModel({ color: 'blue', line: 'dotted', width: 3 }), { renderer });
    for (const path of nodes(interval(view), 'path')) {
      assert.equal(path.getAttribute('stroke'), '#0000ff');
      assert.equal(path.getAttribute('stroke-width'), '3');
      assert.equal(path.getAttribute('stroke-dasharray'), renderer === 'inkstick' ? '1 5' : '1 8');
    }
  });

  test(`${renderer} preserves measured placement when clearing the independent interval stroke`, async () => {
    const model = makeModel({ width: 0, text: { color: { kind: 'conditional-color', light: '#163e61', dark: '#e5edce' } } },
      duration.label, { pageStyle: { background: '#182334' } });
    const visible = await render(makeModel({}), { renderer });
    const cleared = await render(model, { renderer });
    assert.equal(nodes(interval(cleared), 'path').length, 0);
    assert.deepEqual(cleared.layout.durations.map(row => [row.fromY, row.toY, row.labelWidth, row.labelHeight]),
      visible.layout.durations.map(row => [row.fromY, row.toY, row.labelWidth, row.labelHeight]));
    assert.ok(glyphs(cleared).every(node => node.getAttribute('fill') === '#e5edce'));
  });
}

test('styled durations retain their authored captions in terminal output', async () => {
  const { text } = await renderText(example);
  assert.match(text, /Check authorization/);
  assert.match(text, /File the signed receipt/);
});
