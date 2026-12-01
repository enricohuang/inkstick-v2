import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, parseDiagram, render, rendererNames } from '@inkstick/core';

const model = JSON.parse(await readFile(new URL('../examples/timing-ruler.json', import.meta.url), 'utf8'));
const xmlOf = svg => new DOMParser().parseFromString(svg, 'image/svg+xml');
const all = (node, tag) => Array.from(node.getElementsByTagName(tag));

for (const renderer of rendererNames) test(`Timing ruler stroke and measured labels in ${renderer}`, async () => {
  const { layout, svg } = await render(model, { renderer });
  const xml = xmlOf(svg);
  const groups = all(xml, 'g');
  const ruler = groups.find(group => group.getAttribute('data-timing-ruler') === 'true');
  const marks = all(ruler, 'g').filter(group => group.hasAttribute('data-timing-ruler-mark'));
  assert.deepEqual(marks.map(mark => mark.getAttribute('data-timing-ruler-mark')), ['2', '3', '17']);
  assert.ok(all(ruler, 'path').every(path => path.getAttribute('stroke') === '#000080' && path.getAttribute('stroke-width') === '5' && path.getAttribute('stroke-dasharray') === '9 3'));
  for (const label of ['Scan', 'Review', 'Release', 'time (s)']) {
    const text = all(xml, 'text').find(node => node.textContent === label);
    assert.equal(text.getAttribute('font-size'), '22');
    assert.equal(text.getAttribute('fill'), '#008080');
  }
  assert.equal(layout.axis.rulerY, layout.plotBottom + 10.5);
  assert.equal(layout.axis.tickEndY - layout.axis.rulerY, 6);
  assert.notEqual(layout.axis.ticks[0].y, layout.axis.ticks[1].y);
  assert.deepEqual(layout.ticks.map(tick => tick.x), [2, 3, 17].map(at => layout.xOrigin + at * layout.scale));
});

test('canonical builder, invisible ruler stroke and hidden axis preserve times', async () => {
  const { type, tracks, ...options } = model;
  const builder = diagram(type, options).signal(tracks[0]);
  assert.deepEqual(builder.build(), parseDiagram(model));
  const zero = await render({ ...model, timeAxisStyle: { ...model.timeAxisStyle, width: 0 } });
  const ruler = all(xmlOf(zero.svg), 'g').find(group => group.getAttribute('data-timing-ruler') === 'true');
  assert.ok(all(ruler, 'path').every(path => path.getAttribute('stroke') === 'none'));
  assert.match(zero.svg, />Scan<\/text>/);
  const hidden = await render({ ...model, timeAxis: 'hidden', timeTicks: undefined });
  assert.deepEqual(zero.layout.tracks, hidden.layout.tracks);
  assert.deepEqual(hidden.layout.axis.ticks, []);
  assert.doesNotMatch(hidden.svg, /data-timing-ruler|>Scan<\/text>/);
});
