import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, parseModel, render, rendererNames } from '@inkstick/core';

const sample = JSON.parse(await readFile(new URL('../examples/sequence-message-strokes.json', import.meta.url), 'utf8'));
const [request, reply] = sample.events;
const messageGroups = svg => Array.from(new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName('g'))
  .filter(node => node.hasAttribute('data-message'));
const paths = group => Array.from(group.getElementsByTagName('path'));
const paint = element => ['stroke', 'stroke-width', 'stroke-dasharray'].map(key => element.getAttribute(key));

test('the builder retains the same Sequence message pen and caption style as JSON', () => {
  const input = diagram('sequence', { seed: sample.seed }).participant('Desk').participant('Tray')
    .message('Desk', 'Tray', request.label, { style: request.style })
    .message('Tray', 'Desk', reply.label, { kind: 'reply', style: reply.style });
  assert.deepEqual(input.build(), parseModel({ ...sample, participants: sample.participants.map(row => ({ ...row, label: row.id })) }));
});

for (const renderer of rendererNames) {
  const defaultWidth = renderer === 'inkstick' ? '1.6' : '2';
  test(`${renderer} uses authored distances while keeping the message kind and endpoint glyph`, async () => {
    const view = await render(sample, { renderer });
    const [forward, reverse] = messageGroups(view.svg);
    assert.deepEqual(paint(paths(forward)[0]), ['#286580', '3', '7 2 4 1']);
    assert.equal(forward.getAttribute('data-target-marker'), 'triangle-filled');
    assert.equal(reverse.getAttribute('data-kind'), 'reply');
    const blue = renderer === 'inkstick' ? '#315d91' : '#1971c2';
    assert.deepEqual(paint(paths(reverse)[0]), [blue, defaultWidth, null]);
    assert.equal(paths(reverse).at(-1).getAttribute('stroke'), blue);
    assert.equal(view.layout.rows[1].event.from, 'Tray');
  });

  test(`${renderer} distinguishes a named dotted pen from exact authored arrays`, async () => {
    const events = [{ ...request, style: { line: 'dotted', width: 3 } }, { ...reply, style: { line: 'dotted', dash: [0, 0] } }];
    const view = await render({ ...sample, events }, { renderer });
    const [first, second] = messageGroups(view.svg);
    const pattern = renderer === 'inkstick' ? '1 5' : '1 8';
    assert.deepEqual(paint(paths(first)[0]).slice(1), ['3', pattern]);
    assert.deepEqual(paint(paths(second)[0]).slice(1), [defaultWidth, null]);
  });

  test(`${renderer} permits zero shaft width while still painting the selected endpoint`, async () => {
    const view = await render({ ...sample, events: [{ ...request, style: { color: '#286580', width: 0 } }] }, { renderer });
    const [message] = messageGroups(view.svg);
    assert.ok(paths(message).filter(path => Number(path.getAttribute('stroke-width')) > 0)
      .every(path => path.getAttribute('stroke') === '#286580'));
    const glyph = Array.from(message.getElementsByTagName('polygon'))[0];
    assert.equal(glyph.getAttribute('fill'), '#286580');
    assert.equal(glyph.getAttribute('stroke-width'), defaultWidth);
  });
}

test('the authored shaft pen uses the model seed', async () => {
  const inputs = { ...sample, events: [{ ...request, style: { ...request.style, roughness: 2 } }] };
  const options = { metadata: false };
  const a = await render(inputs, options);
  const b = await render(inputs, options);
  const c = await render({ ...inputs, seed: inputs.seed + 1 }, options);
  const shaft = view => paths(messageGroups(view.svg)[0])[0].getAttribute('d');
  assert.equal(shaft(a), shaft(b));
  assert.notEqual(shaft(a), shaft(c));
});
