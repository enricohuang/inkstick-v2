import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, exportXmi, parseModel, render, renderPageFromResult, renderText, rendererNames, StrokeStyleSchema } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/sequence-lifeline-strokes.json', import.meta.url), 'utf8'));
const nodes = ({ svg }, participant, segment) => Array.from(new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName('g'))
  .filter(node => node.getAttribute('data-lifeline') === participant && (node.getAttribute('data-lifeline-segment') || 'normal') === segment);
const strokes = groups => groups.flatMap(node => Array.from(node.getElementsByTagName('path'), path => ({
  color: path.getAttribute('stroke'), width: Number(path.getAttribute('stroke-width')), dash: path.getAttribute('stroke-dasharray'),
})));
const unique = values => values.filter((value, index) => values.findIndex(item => JSON.stringify(item) === JSON.stringify(value)) === index);

test('stroke-only options flow from a typed builder participant to the canonical model', () => {
  const lifelineStyle = StrokeStyleSchema.parse({ color: '#245b70', line: 'solid' });
  const lifelineDelayStyle = StrokeStyleSchema.parse({ dash: [1, 4], width: 3 });
  const result = diagram('sequence').participant('Desk', 'Authorization desk', { lifelineStyle, lifelineDelayStyle }).delay().build();
  assert.deepEqual(result, parseModel({ version: 1, type: 'sequence', participants: [{
    id: 'Desk', label: 'Authorization desk', lifelineStyle, lifelineDelayStyle,
  }], events: [{ type: 'delay', label: '…' }] }));
  assert.equal(StrokeStyleSchema.safeParse({ text: { size: 21 } }).success, false);
  assert.equal(StrokeStyleSchema.safeParse({ background: 'gray' }).success, false);
});

for (const renderer of rendererNames) {
  test(`${renderer} selects each normal and paused Lifeline stroke in the runnable example`, async () => {
    const view = await render(example, { renderer });
    const dashWidth = renderer === 'inkstick' ? 1.8 : 2.5;
    const solidWidth = renderer === 'inkstick' ? 1.6 : 2;
    const dotted = renderer === 'inkstick' ? '1 5' : '1 6';
    assert.deepEqual(unique(strokes(nodes(view, 'Desk', 'normal'))), [{ color: '#245b70', width: 2, dash: null }]);
    assert.deepEqual(unique(strokes(nodes(view, 'Desk', 'delay'))), [
      { color: '#7a4150', width: dashWidth, dash: '6 2 3 2' }, { color: '#254967', width: solidWidth, dash: null },
    ]);
    assert.deepEqual(unique(strokes(nodes(view, 'Tray', 'delay'))), [
      { color: '#326938', width: 1, dash: dotted }, { color: '#254967', width: 1, dash: null },
    ]);
  });

  test(`${renderer} can hide the normal stem and keep the authored pause on its logical page`, async () => {
    const first = example.events[0], pause = example.events[1], reply = example.events[2];
    const input = { ...example, participants: [
      { id: 'Desk', lifelineStyle: { width: 0 }, lifelineDelayStyle: { color: '#7a4150', width: 3 } },
      example.participants[1],
    ], events: [first, { type: 'page-break', title: 'Authorization' }, pause, reply] };
    const whole = await render(input, { renderer });
    const front = renderPageFromResult(whole, 1), rear = renderPageFromResult(whole, 2);
    assert.equal(nodes(front, 'Desk', 'normal').length, 0);
    assert.equal(nodes(rear, 'Desk', 'normal').length, 0);
    assert.deepEqual(unique(strokes(nodes(rear, 'Desk', 'delay'))), [{ color: '#7a4150', width: 3, dash: '1 4' }]);
  });
}

test('terminal and drawing XMI retain the same authored pause and participant IDs', async () => {
  assert.match((await renderText(example)).text, /Await the signed receipt/);
  const xmi = exportXmi(example, { metadata: false });
  assert.equal(xmi.messageCount, 3);
  assert.deepEqual(xmi.model.participants[0].lifelineDelayStyle, example.participants[0].lifelineDelayStyle);
});
