import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { applyStyleRules, diagram, parseDiagram, render, rendererNames } from '@inkstick/core';

const model = JSON.parse(await readFile(new URL('../examples/timing-signal-paint.json', import.meta.url), 'utf8'));

test('visible signal qualifiers preserve typed sample values and scoped defaults', () => {
  const { type, tracks, ...options } = model;
  const builder = diagram(type, options);
  for (const track of tracks) builder.signal(track);
  const authored = builder.build();
  assert.deepEqual(authored, parseDiagram(model));
  const [gate, permit] = applyStyleRules(authored).tracks;
  assert.deepEqual(gate.signalStyle, { color: 'navy', width: 3 });
  assert.equal(gate.style, undefined);
  assert.deepEqual(gate.changes, authored.tracks[0].changes);
  assert.equal(permit.signalStyle.background, 'wheat');
});

test('sample paint overrides the shared trace and gaps retain their temporal width', async () => {
  for (const renderer of rendererNames) {
    const { layout, svg } = await render(model, { renderer });
    const xml = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const groups = Array.from(xml.getElementsByTagName('g'));
    const gate = groups.find(group => group.getAttribute('data-track') === 'Gate');
    const traces = Array.from(gate.getElementsByTagName('g')).filter(group => group.getAttribute('data-timing-trace') === 'state');
    const paths = traces.map(trace => Array.from(trace.getElementsByTagName('path')));
    assert.ok(paths[0].some(path => path.getAttribute('stroke') === '#000080' && path.getAttribute('stroke-width') === '3'));
    assert.ok(paths[1].some(path => path.getAttribute('stroke') === '#800080' && path.getAttribute('stroke-width') === '4'));
    const permit = groups.find(group => group.getAttribute('data-track') === 'Permit');
    const cells = Array.from(permit.getElementsByTagName('g')).filter(group => group.hasAttribute('data-timing-span'));
    assert.deepEqual(cells.map(cell => cell.getAttribute('data-state')), ['Preparing', 'Issued']);
    assert.ok(cells.every(cell => Array.from(cell.getElementsByTagName('path')).some(path => path.getAttribute('fill') === '#f5deb3')));
    assert.equal(layout.tracks[1].intervals[1].from, 8);
    assert.equal(layout.tracks[1].intervals[1].to, 16);
  }
});
