import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { render, rendererNames } from '@inkstick/core';

const model = JSON.parse(await readFile(new URL('../examples/timing-automatic-ruler.json', import.meta.url), 'utf8'));

test('automatic numeric ticks begin at the signed window start and share guide identities', async () => {
  for (const renderer of rendererNames) {
    const { layout, svg } = await render(model, { renderer });
    assert.deepEqual(layout.ticks.map(tick => tick.label), ['-0.2', '-0.1', '0', '0.1', '0.2', '0.3', '0.4', '0.5', '0.6']);
    assert.ok(layout.ticks.every((tick, index) => Math.abs(tick.at - (index - 2) / 10) < 1e-12));
    const xml = new DOMParser().parseFromString(svg, 'image/svg+xml');
    const guides = Array.from(xml.getElementsByTagName('g')).filter(group => group.hasAttribute('data-timing-grid'));
    assert.deepEqual(guides.map(group => Number(group.getAttribute('data-timing-grid'))), layout.ticks.map(tick => tick.at));
    assert.equal(layout.tracks[0].intervals[1].from, 0.2);
  }
});

test('numeric captions preserve full units and explicit scales override the automatic step', async () => {
  const large = await render({ ...model, startTime: 1000, duration: 10000, tracks: [{ ...model.tracks[0], changes: [] }] });
  assert.deepEqual(large.layout.ticks.map(tick => tick.label), ['1000', '2000', '3000', '4000', '5000', '6000', '7000', '8000', '9000', '10000', '11000']);
  const scaled = await render({ ...model, scale: { units: 0.2, pixels: 96 } });
  assert.deepEqual(scaled.layout.ticks.map(tick => tick.label), ['-0.2', '0', '0.2', '0.4', '0.6']);
  assert.equal(scaled.layout.ticks.at(-1).x - scaled.layout.xOrigin, 384);
});
