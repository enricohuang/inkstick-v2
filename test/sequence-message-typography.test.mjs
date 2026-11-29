import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, parseModel, render, renderPageFromResult, renderText, rendererNames } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/sequence-message-typography.json', import.meta.url), 'utf8'));
const [request, page, reply] = example.events;
const model = (text, label = reply.label, extra = {}) => ({
  ...example, events: [request, { ...reply, label, style: text && { text } }], ...extra,
});
const letters = svg => Array.from(new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName('text'))
  .filter(node => node.getAttribute('aria-hidden') !== 'true');
const placed = node => Number(/^translate\(([^ ]+)/.exec(node.getAttribute('transform'))[1]);

test('the builder produces the same canonical message typography as JSON', () => {
  const built = diagram('sequence', { seed: example.seed }).participant('Desk').participant('Tray')
    .message('Desk', 'Tray', request.label).pageBreak(page.title)
    .message('Tray', 'Desk', reply.label, { kind: 'reply', style: reply.style }).build();
  assert.deepEqual(built, parseModel({ ...example, participants: example.participants.map(row => ({ ...row, label: row.id })) }));
});

for (const renderer of rendererNames) {
  test(`${renderer} reserves the measured face and right-aligns it in both whole and selected views`, async () => {
    const drawing = await render(example, { renderer });
    const plain = await render(model(undefined), { renderer });
    assert.ok(drawing.layout.lifelines[1].x > plain.layout.lifelines[1].x);
    for (const view of [drawing, renderPageFromResult(drawing, 2)]) {
      const [send, receive] = view.layout.lifelines;
      const [long, short] = letters(view.svg).filter(node => ['Verify the signed receipt', 'File the signed copy'].includes(node.textContent));
      for (const glyph of [long, short]) {
        assert.equal(glyph.getAttribute('font-family'), 'Inkstick Mono');
        assert.equal(glyph.getAttribute('font-size'), '20');
        assert.equal(glyph.getAttribute('fill'), '#163e61');
      }
      assert.ok(placed(short) > placed(long));
      assert.ok(placed(long) > send.x && placed(short) < receive.x);
      assert.equal(view.layout.rows.at(-1).event.from, 'Tray');
    }
  });

  test(`${renderer} applies wrapping, emphasis and conditional text ink before row placement`, async () => {
    const label = 'Verify the signed package and confirm that the duplicate is filed';
    const text = { size: 19, wrapWidth: 122, bold: true, italic: true,
      color: { kind: 'conditional-color', light: '#163e61', dark: '#e5edce' } };
    const wrapped = await render(model(text, label, { pageStyle: { background: '#182334' } }), { renderer });
    const single = await render(model({ ...text, wrapWidth: 0 }, label), { renderer });
    const summary = wrapped.layout.rows.at(-1);
    assert.ok(summary.lines.length > 2);
    assert.deepEqual(single.layout.rows.at(-1).lines, [label]);
    assert.ok(summary.y > single.layout.rows.at(-1).y);
    const caption = letters(wrapped.svg).filter(node => summary.lines.includes(node.textContent));
    assert.equal(caption.length, summary.lines.length);
    assert.ok(caption.every(node => node.getAttribute('fill') === '#e5edce'
      && Number(node.getAttribute('stroke-width')) > 0));
  });
}

test('terminal output retains an authored message irrespective of its vector glyph size', async () => {
  const input = model({ size: 0 }, 'Keep this receipt number');
  assert.doesNotMatch((await render(input)).svg, /Keep this receipt number/);
  assert.match((await renderText(input)).text, /Keep this receipt number/);
});

test('message captions use the selected page surface as their readable outline', async () => {
  const background = { kind: 'linear-gradient', from: '#f3e9cb', to: '#adcde5', direction: 'vertical' };
  const label = 'Keep this receipt number';
  for (const renderer of rendererNames) {
    const view = await render(model(undefined, label, { pageStyle: { background } }), { renderer });
    const glyph = letters(view.svg).find(node => node.textContent === label);
    assert.equal(glyph.getAttribute('paint-order'), 'stroke fill');
    assert.equal(glyph.getAttribute('stroke-width'), '6');
    const id = /^url\(#([^)]*)\)$/.exec(glyph.getAttribute('stroke'))[1];
    const stops = Array.from(glyph.ownerDocument.getElementById(id).getElementsByTagName('stop'));
    assert.deepEqual(stops.map(node => node.getAttribute('stop-color')), [background.from, background.to]);
  }
});

test('a bold caption has one visible text run and a decorative outline on its selected page', async () => {
  const label = 'Confirm authorization';
  const model = { ...example, pageStyle: { background: '#182334' },
    events: [request, page, { ...reply, label, style: { text: { bold: true, color: '#f8fafc' } } }] };
  for (const renderer of rendererNames) {
    const result = await render(model, { renderer });
    const { svg } = renderPageFromResult(result, 2);
    const root = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const runs = Array.from(root.getElementsByTagName('text')).filter(node => node.textContent === label);
    assert.equal(runs.length, 2);
    const [outline, glyph] = runs;
    assert.equal(outline.getAttribute('aria-hidden'), 'true');
    assert.equal(outline.getAttribute('stroke'), '#182334');
    assert.equal(glyph.getAttribute('fill'), '#f8fafc');
    assert.equal(glyph.getAttribute('stroke'), '#f8fafc');
    assert.equal(glyph.getAttribute('transform'), outline.getAttribute('transform'));
  }
});
