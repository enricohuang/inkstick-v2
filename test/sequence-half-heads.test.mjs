import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { render, renderPageFromResult, rendererNames, validateModel } from '@inkstick/core';

const sample = JSON.parse(await readFile(new URL('../examples/sequence-half-heads.json', import.meta.url), 'utf8'));
const [forward, reverse] = sample.events;
const messages = svg => Array.from(new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName('g'))
  .filter(node => node.hasAttribute('data-message'));
const points = node => node.getAttribute('points').split(' ').map(point => point.split(',').map(Number));

for (const renderer of rendererNames) {
  test(`${renderer} keeps the selected wing above or below its shaft in either direction`, async () => {
    const view = await render(sample, { renderer });
    const [request, reply] = view.layout.rows;
    const [send, receive] = messages(view.svg);
    assert.equal(send.getAttribute('data-source-half'), 'top');
    assert.equal(send.getAttribute('data-target-half'), 'bottom');
    assert.equal(receive.getAttribute('data-source-half'), 'top');
    assert.equal(receive.getAttribute('data-target-half'), 'bottom');
    const desk = view.layout.lifelines[0].x;
    const source = points(send.getElementsByTagName('polygon')[0]);
    const target = points(receive.getElementsByTagName('polygon')[0]);
    assert.equal(source.length, 3);
    assert.equal(target.length, 3);
    assert.deepEqual(source[0], [desk, request.y]);
    assert.deepEqual(target[0], [desk, reply.y]);
    assert.deepEqual(source.map(point => point[1]).sort((a, b) => a - b), [request.y - 7, request.y, request.y]);
    assert.deepEqual(target.map(point => point[1]).sort((a, b) => a - b), [reply.y, reply.y, reply.y + 7]);
    assert.equal(reply.event.kind, 'reply');
  });

  test(`${renderer} rotates a half head with a slanted receiving occurrence on its selected page`, async () => {
    const events = [forward, { type: 'page-break', title: 'Filing' }, { ...reverse, slant: 52 }];
    const whole = await render({ ...sample, events }, { renderer });
    const selected = renderPageFromResult(whole, 2);
    const row = selected.layout.rows[0];
    const [message] = messages(selected.svg);
    const [tip, base, shoulder] = points(message.getElementsByTagName('polygon')[0]);
    assert.deepEqual(tip, [selected.layout.lifelines[0].x, row.receiveY]);
    assert.ok(shoulder[1] > base[1]);
    assert.equal(row.receiveY - row.y, 52);
    assert.equal(row.event.from, 'Tray');
  });
}

test('half heads require an authored top or bottom wing', () => {
  const notation = { targetHead: { shape: 'filled', half: 'center' } };
  const checked = validateModel({ ...sample, events: [{ ...forward, notation }] });
  assert.equal(checked.ok, false);
  assert.equal(checked.diagnostics[0].path, 'events.0.notation.targetHead.half');
});
