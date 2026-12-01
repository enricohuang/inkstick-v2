import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, parseDiagram, render, rendererNames } from '@inkstick/core';

const model = JSON.parse(await readFile(new URL('../examples/timing-signal-captions.json', import.meta.url), 'utf8'));

test('caption styles and aliased value labels preserve exact canonical samples', () => {
  const { type, tracks, ...options } = model;
  const builder = diagram(type, options);
  for (const track of tracks) builder.signal(track);
  const authored = builder.build();
  assert.deepEqual(authored, parseDiagram(model));
  assert.deepEqual(authored.tracks[1].changes[0], { at: 10, state: 'Signed', style: { text: { size: 26, color: 'purple' } } });
});

test('the backend measures state labels and local ribbon typography independently', async () => {
  for (const renderer of rendererNames) {
    const { layout, svg } = await render(model, { renderer });
    const xml = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const groups = Array.from(xml.getElementsByTagName('g'));
    const desk = groups.find(group => group.getAttribute('data-track') === 'Desk');
    const captions = Array.from(desk.getElementsByTagName('text')).map(row =>
      [row.textContent, row.getAttribute('font-size'), row.getAttribute('fill')]);
    assert.deepEqual(captions, [['Release desk', '24', '#000080'], ['Ready for release', '21', '#ff7f50'], ['Recording seal', '21', '#ff7f50']]);
    const signed = groups.find(group => group.getAttribute('data-state') === 'Signed').getElementsByTagName('text')[0];
    assert.equal(signed.getAttribute('font-size'), '26');
    assert.equal(signed.getAttribute('fill'), '#800080');
    assert.ok(layout.tracks[1].ribbon.height >= layout.tracks[1].ribbon.cells[1].caption.height + 16);
    assert.equal(layout.tracks[1].intervals[1].from, 10);
    assert.equal(layout.tracks[0].states[0].name, 'Ready');
  }
});
