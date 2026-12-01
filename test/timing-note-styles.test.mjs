import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { applyStyleRules, diagram, parseDiagram, render, rendererNames, TimingNoteSchema } from '@inkstick/core';

const source = JSON.parse(await readFile(new URL('../examples/timing-note-styles.json', import.meta.url), 'utf8'));

test('Timing note styles preserve exact signal occurrence and local typography precedence', () => {
  const { tracks, notes, type, ...options } = source;
  const builder = diagram(type, options);
  tracks.forEach(track => builder.signal(track));
  notes.forEach(note => builder.note(note));
  const authored = builder.build();
  assert.deepEqual(authored, parseDiagram(source));
  const [folded, plain] = applyStyleRules(authored).notes;
  assert.equal(folded.track, 'Desk');
  assert.equal(folded.at, 12);
  assert.equal(folded.style.background, 'wheat');
  assert.deepEqual(folded.style.text, { font: 'mono', size: 22, color: 'purple' });
  assert.equal(plain.style.background, undefined);
  assert.equal(TimingNoteSchema.safeParse({ ...notes[0], styleClasses: [] }).success, false);
});

test('folded paint, linked area and plain styled lettering share measured attachment geometry', async () => {
  for (const renderer of rendererNames) {
    const { layout, svg } = await render(source, { renderer });
    const [folded, plain] = layout.notes;
    assert.equal(folded.anchor.x, layout.xOrigin + 12 * layout.scale);
    assert.equal(plain.anchor.x, layout.xOrigin + 22 * layout.scale);
    assert.ok(folded.y + folded.height < folded.anchor.y);
    assert.ok(plain.y > plain.anchor.y);
    const xml = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const groups = Array.from(xml.getElementsByTagName('g')).filter(node => node.hasAttribute('data-timing-note'));
    const rows = Array.from(groups[0].getElementsByTagName('text'));
    assert.equal(rows.length, 2);
    assert.ok(rows.every(row => row.getAttribute('font-size') === '22' && row.getAttribute('fill') === '#800080'));
    assert.equal(groups[0].getElementsByTagName('a')[0].getAttribute('href'), 'https://example.org/inspection');
    assert.ok(Array.from(groups[0].getElementsByTagName('path')).some(path => path.getAttribute('fill') === '#f5deb3'));
    assert.ok(Array.from(groups[0].getElementsByTagName('g')).some(group => group.getAttribute('data-shadow-distance') === '3'));
    assert.ok(Array.from(groups[1].getElementsByTagName('path')).every(path => path.getAttribute('fill') === 'none'));
    assert.equal(groups[1].getElementsByTagName('text')[0].getAttribute('fill'), '#008080');
  }
});
