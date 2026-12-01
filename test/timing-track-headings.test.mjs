import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { applyStyleRules, diagram, parseDiagram, render, rendererNames } from '@inkstick/core';

const model = JSON.parse(await readFile(new URL('../examples/timing-track-headings.json', import.meta.url), 'utf8'));

test('Timing headings share family and mode defaults with per-track overrides', () => {
  const { type, tracks, ...options } = model;
  const builder = diagram(type, options);
  for (const track of tracks) builder.signal(track);
  const built = builder.build();
  assert.deepEqual(built, parseDiagram(model));
  const [desk, bay] = applyStyleRules(built).tracks;
  assert.deepEqual(desk.style.text, { font: 'mono', size: 24, color: 'purple' });
  assert.deepEqual(bay.style.text, { font: 'mono', size: 21, color: 'navy' });
  assert.deepEqual(desk.changes, built.tracks[0].changes);
});

test('individual links inside a Timing heading retain their own targets', async () => {
  const source = { ...model, textFormat: 'creole', tracks: model.tracks.map(track => track.id === 'Desk'
    ? { ...track, label: 'Release desk [[https://example.org/receipts receipts]]' } : track) };
  const { svg } = await render(source);
  const xml = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const links = Array.from(xml.getElementsByTagName('a'));
  assert.ok(links.some(link => link.getAttribute('href') === 'https://example.org/inspection'));
  assert.ok(links.some(link => link.getAttribute('href') === 'https://example.org/receipts'));
  assert.ok(links.every(link => link.getElementsByTagName('a').length === 0));
});

test('a linked heading owns only its measured caption rows', async () => {
  for (const renderer of rendererNames) {
    const { layout, svg } = await render(model, { renderer });
    const track = layout.tracks[0];
    assert.equal(track.captionRows.length, 2);
    assert.ok(track.top + track.captionRows.reduce((height, row) => height + row.height, 0) < track.stateY.Ready);
    const xml = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const group = Array.from(xml.getElementsByTagName('g')).find(node => node.getAttribute('data-track') === 'Desk');
    const link = group.getElementsByTagName('a')[0];
    assert.equal(link.getAttribute('href'), 'https://example.org/inspection');
    assert.equal(link.getElementsByTagName('title')[0].textContent, 'Dock inspection guide');
    const captions = Array.from(link.getElementsByTagName('text'));
    assert.deepEqual(captions.map(row => row.textContent), ['Release desk', 'South entrance']);
    assert.ok(captions.every(row => row.getAttribute('fill') === '#800080' && row.getAttribute('font-size') === '24'));
    assert.equal(link.getElementsByTagName('path').length, 0);
  }
});
