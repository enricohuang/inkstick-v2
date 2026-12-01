import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, EdgeStyleSchema, parseDiagram, render, rendererNames, TimingMessageSchema } from '@inkstick/core';

const source = JSON.parse(await readFile(new URL('../examples/timing-message-style.json', import.meta.url), 'utf8'));
const xml = svg => new DOMParser().parseFromString(svg, 'image/svg+xml');
const messageGroup = (svg, index) => Array.from(xml(svg).getElementsByTagName('g'))
  .find(group => group.getAttribute('data-timing-message') === String(index));

test('the Timing builder uses shared paint and retains authored endpoints and links', () => {
  const candidate = source.messages[0];
  assert.ok(EdgeStyleSchema.safeParse(candidate.style).success);
  assert.equal(TimingMessageSchema.safeParse({ ...candidate, style: { headColor: 'none' } }).success, false);
  const { type, tracks, messages, ...options } = source;
  const builder = diagram(type, options);
  tracks.forEach(track => builder.signal(track));
  messages.forEach(message => builder.message(message));
  assert.deepEqual(builder.build(), parseDiagram(source));
});

test('Timing shafts and caption geometry use the authored pen, font and hyperlink', async () => {
  for (const renderer of rendererNames) {
    const { svg, layout } = await render(source, { renderer });
    const message = layout.messages[0];
    assert.ok(message.from.x < message.to.x);
    assert.ok(message.captionWidth > 100);
    const group = messageGroup(svg, 0);
    const text = Array.from(group.getElementsByTagName('text'));
    assert.ok(text.every(row => row.getAttribute('font-size') === '22' && row.getAttribute('fill') === '#800080'));
    assert.ok(Array.from(group.getElementsByTagName('path')).some(path => path.getAttribute('stroke-dasharray') === '6 3'));
    assert.ok(Array.from(group.getElementsByTagName('a')).some(anchor => anchor.getAttribute('href') === 'https://example.org/docs/receipts'));
    assert.ok(layout.messages[1].route.length > 2);
    const loop = messageGroup(svg, 1);
    assert.ok(Array.from(loop.getElementsByTagName('*')).some(element => element.getAttribute('stroke')?.startsWith('url(#')));
  }
});

test('a large hidden-shaft caption stays inside the sheet and preserves the message', async () => {
  const input = structuredClone(source);
  input.messages[0].label = 'A long caption for the receipt one two three four five six seven eight';
  input.messages[0].style = { hidden: true, text: { size: 39, wrapWidth: 160 } };
  const { layout, svg } = await render(input);
  const message = layout.messages[0];
  assert.ok(message.lines.length > 4);
  assert.ok(message.y >= 0 && message.x - message.captionWidth / 2 >= 0 && message.x + message.captionWidth / 2 <= layout.width);
  const group = messageGroup(svg, 0);
  assert.equal(group.getElementsByTagName('path').length, 0);
  assert.ok(group.getElementsByTagName('text').length > 4);
});
