import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { render, renderText, rendererNames, validateModel } from '@inkstick/core';

const sample = JSON.parse(await readFile(new URL('../examples/sequence-message-decorations.json', import.meta.url), 'utf8'));
const [request] = sample.events;
const nodes = (root, name) => Array.from(root.getElementsByTagName(name));
const messages = svg => nodes(new DOMParser().parseFromString(svg, 'image/svg+xml'), 'g').filter(g => g.hasAttribute('data-message'));
const decoration = (group, role) => nodes(group, 'g').find(g => g.getAttribute('data-end-decoration') === role);
const extentX = path => {
  const coordinates = path.getAttribute('d').match(/[-+]?(?:\d*\.\d+|\d+\.?\d*)(?:e[-+]?\d+)?/gi).map(Number);
  const xs = coordinates.filter((_, index) => index % 2 === 0);
  return [Math.min(...xs), Math.max(...xs)];
};

for (const renderer of rendererNames) {
  test(`${renderer} joins a circled sender and crossed receiver with their measured shaft clearance`, async () => {
    const { svg, layout } = await render(sample, { renderer });
    const [message] = messages(svg);
    const [source, target] = layout.lifelines;
    assert.equal(message.getAttribute('data-source-marker'), 'open');
    assert.equal(message.getAttribute('data-target-marker'), 'none');
    assert.equal(message.getAttribute('data-kind'), 'sync');
    assert.deepEqual(extentX(nodes(message, 'path')[0]), [source.x + 8, target.x - 7]);
    const circle = decoration(message, 'source:circle');
    const cross = decoration(message, 'target:cross');
    assert.ok(nodes(circle, 'path').some(path => path.getAttribute('fill') === '#286580'));
    assert.ok(nodes(cross, 'path').every(path => path.getAttribute('stroke-width') === '2'
      && path.getAttribute('stroke') === '#286580'));
  });

  test(`${renderer} retains a selected half head after the circle on a reversed message`, async () => {
    const { svg, layout } = await render(sample, { renderer });
    const reply = messages(svg)[1];
    assert.ok(decoration(reply, 'source:cross') && decoration(reply, 'target:circle'));
    assert.equal(reply.getAttribute('data-target-marker'), 'triangle-filled');
    assert.equal(reply.getAttribute('data-target-half'), 'bottom');
    assert.deepEqual([layout.rows[1].event.from, layout.rows[1].event.to], ['Tray', 'Desk']);
  });
}

test('a decoration override is located when it targets the unknown message end', () => {
  const invalid = {
    ...request, from: { kind: 'found', side: 'left', short: true }, notation: { sourceDecoration: 'cross' },
  };
  const result = validateModel({ ...sample, events: [invalid] });
  assert.equal(result.ok, false);
  assert.ok(result.diagnostics.some(row => row.code === 'message-endpoint-notation' && row.path === 'events.0.notation'));
});

test('the terminal projection retains the cross glyph and authored caption', async () => {
  const { text } = await renderText(sample);
  assert.match(text, /Verify the signed receipt/);
  assert.match(text, /[xX×]/);
});
