import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { render, rendererNames } from '@inkstick/core';

const model = JSON.parse(await readFile(new URL('../examples/timing-duration-bands.json', import.meta.url), 'utf8'));

test('disjoint durations share a band while overlapping spans and bottom notes reserve their own space', async () => {
  for (const renderer of rendererNames) {
    const { layout } = await render(model, { renderer });
    const bands = new Map(layout.constraintBands.map(band => [band.index, band]));
    assert.equal(bands.size, 4);
    assert.equal(bands.get(0).y, bands.get(1).y);
    assert.ok(bands.get(2).y > bands.get(0).y);
    assert.ok(bands.get(0).y - bands.get(0).labelHeight >= layout.notes[0].y + layout.notes[0].height);
    assert.ok(Math.max(...layout.constraintBands.map(band => band.y)) < layout.tracks[1].top);
  }
});

test('reverse-track durations retain their exact directed contacts below the earlier track', async () => {
  const { layout, svg } = await render(model);
  const cross = layout.constraints[3];
  assert.equal(cross.from.x, layout.xOrigin + 14 * layout.scale);
  assert.equal(cross.to.x, layout.xOrigin + 16 * layout.scale);
  assert.equal(cross.from.y, layout.tracks[1].stateY.Open);
  assert.equal(cross.to.y, layout.tracks[0].stateY.Ready);
  assert.ok(cross.to.y < cross.y && cross.y < cross.from.y);
  assert.ok(cross.y < layout.plotBottom);
  assert.match(svg, /data-timing-constraint="3" data-constraint="Send receipt"/);
});
