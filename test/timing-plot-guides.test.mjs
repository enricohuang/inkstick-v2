import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, parseDiagram, render, rendererNames } from '@inkstick/core';

const model = JSON.parse(await readFile(new URL('../examples/timing-plot-guides.json', import.meta.url), 'utf8'));
const groupsOf = svg => Array.from(new DOMParser().parseFromString(svg, 'image/svg+xml').getElementsByTagName('g'));

for (const renderer of rendererNames) test(`Timing guides align with tick marks independently of the ruler in ${renderer}`, async () => {
  const { layout, svg } = await render(model, { renderer });
  const groups = groupsOf(svg);
  const guides = groups.filter(group => group.hasAttribute('data-timing-grid'));
  const highlight = groups.findIndex(group => group.hasAttribute('data-timing-highlight'));
  const firstTrack = groups.findIndex(group => group.hasAttribute('data-track'));
  assert.deepEqual(guides.map(group => group.getAttribute('data-timing-grid')), ['6', '15']);
  for (const [index, guide] of guides.entries()) {
    assert.ok(highlight < groups.indexOf(guide) && groups.indexOf(guide) < firstTrack);
    const [line] = guide.getElementsByTagName('path');
    assert.equal(line.getAttribute('stroke'), '#008080');
    assert.equal(line.getAttribute('stroke-width'), '3');
    assert.equal(line.getAttribute('stroke-dasharray'), '4 8');
    const coordinates = line.getAttribute('d').match(/-?\d+(?:\.\d+)?/g).map(Number);
    const xs = coordinates.filter((_, position) => position % 2 === 0);
    assert.ok(xs.length >= 2 && xs.every(x => Math.abs(x - layout.ticks[index].x) < 0.01));
  }
  const ruler = groups.find(group => group.hasAttribute('data-timing-ruler'));
  assert.ok(Array.from(ruler.getElementsByTagName('path')).every(path => path.getAttribute('stroke') === '#000080' && path.getAttribute('stroke-width') === '4'));
});

test('canonical guides preserve builder inputs, numeric layout, and hidden-axis behavior', async () => {
  const { type, tracks, ...options } = model;
  const builder = diagram(type, options);
  for (const track of tracks) builder.signal(track);
  assert.deepEqual(builder.build(), parseDiagram(model));
  const shown = await render(model);
  const zero = await render({ ...model, timeGridStyle: { width: 0 } });
  assert.deepEqual(zero.layout.tracks, shown.layout.tracks);
  assert.deepEqual(zero.layout.ticks, shown.layout.ticks);
  assert.ok(groupsOf(zero.svg).filter(group => group.hasAttribute('data-timing-grid')).every(group => !group.getElementsByTagName('path').length));
  const hidden = await render({ ...model, timeAxis: 'hidden', timeTicks: undefined });
  assert.deepEqual(hidden.layout.tracks, shown.layout.tracks);
  assert.doesNotMatch(hidden.svg, /data-timing-grid|data-timing-ruler/);
});
