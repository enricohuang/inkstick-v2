import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import {
  diagram, exportXmi, parseModel, render, rendererNames, renderPageFromResult, validateModel,
} from '@inkstick/core';

const sample = JSON.parse(await readFile(new URL('../examples/sequence-partitions.json', import.meta.url), 'utf8'));
const participants = [{ id: 'Desk', label: 'Desk' }, { id: 'Tray', label: 'Tray' }];
const input = (events, fields) => ({ version: 1, type: 'sequence', participants, events, ...fields });
const partition = (label, events) => ({ type: 'group', notation: 'partition', label, events });
const message = (label = 'Verify receipt') => ({ type: 'message', from: 'Desk', to: 'Tray', label });
const messageRows = result => result.layout.rows.filter(row => row.event.type === 'message');

test('partition is a presentation notation on a canonical group', () => {
  const built = diagram('sequence').participant('Desk').participant('Tray')
    .partition('Verify signatures [intake]', body => body.message('Desk', 'Tray', 'Verify receipt')).build();
  const model = input([partition('Verify signatures [intake]', [message()])]);
  assert.deepEqual(built, parseModel(model));
  const broken = validateModel(input([{ ...model.events[0], notation: 'group' }]));
  assert.deepEqual(broken.diagnostics.map(({ code, path }) => [code, path]), [['schema', 'events.0.notation']]);
});

for (const renderer of rendererNames) {
  test(`${renderer} paints full-width headings around an ordinary nested group`, async () => {
    const image = await render(sample, { renderer });
    const { width, frames } = image.layout;
    assert.deepEqual(frames.map(frame => [frame.operator, frame.x, frame.width]), [
      ['partition', 16, width - 32], ['group', 47, width - 94], ['partition', 16, width - 32],
    ]);
    assert.deepEqual(messageRows(image).map(row => row.number), [3, 4, 5]);
    const tree = new DOMParser().parseFromString(image.svg, 'image/svg+xml');
    const heading = Array.from(tree.getElementsByTagName('text')).find(node => node.textContent === 'Receive the parcel');
    assert.equal(heading.getAttribute('text-anchor'), 'middle');
    assert.equal(Number(heading.getAttribute('x')), width / 2);
  });

  test(`${renderer} keeps nested partitions at the same horizontal margins`, async () => {
    const image = await render(input([partition('Scan', [partition('Verify', [message()])])]), { renderer });
    assert.deepEqual(image.layout.frames.map(({ x, width, y, height }) => [x, width, y, height]), [
      [16, 420, 150, 302], [16, 420, 232, 166],
    ]);
    assert.equal(messageRows(image)[0].y, 314);
  });

  test(`${renderer} places the partition inside a mainframe`, async () => {
    const image = await render(input([partition('Scan', [message()])], { mainframe: { label: 'Receipt review' } }), { renderer });
    const { mainframe, frames } = image.layout;
    const [frame] = frames;
    assert.ok(frame.x > mainframe.x && frame.x + frame.width < mainframe.x + mainframe.width);
    assert.equal(frame.y < messageRows(image)[0].y, true);
  });

  test(`${renderer} carries an execution and partition boundary across logical pages`, async () => {
    const value = input([message('Start'), { type: 'activate', participant: 'Tray' }, partition('Review', [
      message(), { type: 'page-break', title: 'Next' }, message('Continue'),
    ]), { type: 'deactivate', participant: 'Tray' }]);
    const whole = await render(value, { renderer });
    assert.equal(whole.layout.executions.length, 1);
    assert.deepEqual(whole.layout.executions.map(({ start, end }) => [start, end]), [[150, 376]]);
    const first = renderPageFromResult(whole, 1);
    const next = renderPageFromResult(whole, 2);
    assert.equal(first.layout.frames[0].headerLines[0], 'Review');
    assert.equal(next.layout.frames[0].continued, true);
    assert.deepEqual(next.layout.frames[0].headerLines, []);
  });
}

test('drawing partition markup does not create a CombinedFragment in the semantic XMI', () => {
  const artifact = exportXmi(input([partition('Audit', [message()]), message('Finish')]));
  assert.equal(artifact.messageCount, 2);
  assert.doesNotMatch(artifact.xml, /CombinedFragment/);
});
