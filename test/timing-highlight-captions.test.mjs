import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, parseDiagram, render, rendererNames, TimingHighlightSchema } from '@inkstick/core';

const source = JSON.parse(await readFile(new URL('../examples/timing-highlight-captions.json', import.meta.url), 'utf8'));

test('Timing Highlight builder and JSON preserve the shared text and paint options', () => {
  const { type, tracks, highlights, ...options } = source;
  const builder = diagram(type, options);
  tracks.forEach(track => builder.signal(track));
  highlights.forEach(item => builder.highlight(item));
  assert.deepEqual(builder.build(), parseDiagram(source));
  assert.ok(TimingHighlightSchema.safeParse({ from: 0, to: 1, style: { text: { size: 18 }, headGradient: null } }).success);
  assert.equal(TimingHighlightSchema.safeParse({ from: 0, to: 1, style: { headColor: 'none' } }).success, false);
});

test('caption bands measure their own typography and preserve instant or interval positions', async () => {
  for (const renderer of rendererNames) {
    const { layout, svg } = await render(source, { renderer });
    const [range, instant, hidden] = layout.highlights;
    assert.equal(range.label.rows.length, 2);
    assert.ok(instant.label.x < range.label.x + range.label.width);
    assert.ok(range.label.x < instant.label.x + instant.label.width);
    const [upper, lower] = [range.label, instant.label].sort((a, b) => a.y - b.y);
    assert.ok(lower.y >= upper.y + upper.height);
    assert.ok(range.to > range.from);
    assert.equal(instant.from, instant.to);
    assert.ok(hidden.to > hidden.from);
    const xml = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const groups = Array.from(xml.getElementsByTagName('g')).filter(node => node.hasAttribute('data-timing-highlight'));
    const rows = Array.from(groups[0].getElementsByTagName('text'));
    assert.ok(rows.every(row => row.getAttribute('font-size') === '22' && row.getAttribute('fill') === '#800080'));
    assert.ok(groups[0].getElementsByTagName('path').length > 1);
  }
});

test('hidden Highlight paint keeps its caption and timed range', async () => {
  const { svg } = await render(source);
  const xml = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const hidden = Array.from(xml.getElementsByTagName('g')).find(node => node.getAttribute('data-timing-highlight') === '2');
  assert.equal(hidden.getAttribute('data-from'), '22');
  assert.equal(hidden.getAttribute('data-to'), '26');
  assert.equal(hidden.getElementsByTagName('path').length, 0);
  assert.equal(hidden.getElementsByTagName('text')[0].textContent, 'Reserved review');
});
