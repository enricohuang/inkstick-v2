import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { diagram, parseModel, render, renderPages, SequenceFrameOptionsSchema } from '@inkstick/core';

const sample = JSON.parse(await readFile(new URL('../examples/sequence-frame-typography.json', import.meta.url), 'utf8'));

test('group heading and detail captions carry separately measured typography in both renderers', async () => {
  const model = parseModel(sample);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout, svg } = await render(model, { renderer });
    const [group, alternative] = layout.frames;
    assert.equal(group.headerRows[0].appearance.size, 22);
    assert.equal(group.labelRows[0].appearance.style.color, 'purple');
    assert.deepEqual(alternative.guards.map(guard => guard.captionRows[0].appearance.size), [19, 19]);
    assert.match(svg, /font-size="22"/);
    assert.match(svg, /font-size="20"/);
  }
});

test('continued pages retain guard typography and ordered operand message ends', async () => {
  const pages = await renderPages(sample);
  assert.equal(pages.length, 2);
  const continuation = pages[1].layout.frames.find(frame => frame.operator === 'alt');
  assert.equal(continuation.continued, true);
  assert.deepEqual(continuation.headerLines, []);
  const guard = continuation.guards.find(operand => operand.lines.length);
  assert.equal(guard.captionRows[0].appearance.style.color, 'darkgreen');
  const endpoints = pages[1].layout.rows.flatMap(row => row.event.type === 'message' ? [[row.event.from, row.event.to]] : []);
  assert.deepEqual(endpoints, [['Desk', 'Locker']]);
});

test('builder groups and fragments share strict frame options', () => {
  const options = SequenceFrameOptionsSchema.parse({
    style: { text: { size: 18 } },
    headerStyle: { inherit: false, text: { bold: true } },
    labelTextStyle: { size: 21 },
  });
  assert.equal(SequenceFrameOptionsSchema.safeParse({ labels: 'invalid' }).success, false);
  const message = body => body.message('Desk', 'Locker', 'Check the code');
  const model = diagram('sequence').participant('Desk').participant('Locker')
    .group('Parcel pickup', message, options)
    .fragment('opt', [{ guard: 'available', build: message }], options)
    .build();
  for (const event of model.events) {
    for (const key of Object.keys(options)) assert.deepEqual(event[key], options[key]);
  }
});
