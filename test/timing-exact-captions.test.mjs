import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { diagram, render, validateModel } from '@inkstick/core';

const fixture = JSON.parse(await readFile(new URL('../examples/timing-exact-captions.json', import.meta.url)));
const overlap = (a, b) => a.y < b.y + b.height && b.y < a.y + a.height && a.x < b.x + b.width && b.x < a.x + a.width;

test('manual Timing captions keep exact lexical labels at their relative coordinates', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout, svg } = await render(fixture, { renderer });
    assert.deepEqual(layout.ticks.map(tick => [tick.at, tick.label]), fixture.timeTicks.map(tick => [tick.at, tick.label]));
    assert.ok(layout.ticks.every(tick => tick.x === layout.xOrigin + tick.at * layout.scale));
    assert.ok(layout.ticks[1].caption.y !== layout.ticks[2].caption.y);
    assert.match(svg, /9007199254740995\.125/);
    assert.ok(layout.axisTitleY > layout.ticks.at(-1).caption.y);
  }
});

test('nearby sample captions occupy non-overlapping boxes on the same track', async () => {
  const { layout, svg } = await render(fixture);
  const [first, second, later] = layout.notes;
  assert.equal(overlap(first, second), false);
  const [track] = layout.tracks;
  assert.equal(first.anchor.y, track.stateY.locked);
  assert.equal(second.anchor.y, track.stateY.releasing);
  assert.ok(later.anchor.y < later.y);
  assert.match(svg, /data-timing-note-shape="folded"/);
  assert.match(svg, /data-timing-note-shape="plain"/);
  assert.match(svg, /Age &lt; limit/);
});

test('a hidden ruler leaves the plotted values and notes at the same domain positions', async () => {
  const shown = await render(fixture);
  const hidden = await render({ ...fixture, timeAxis: 'hidden' });
  assert.deepEqual(hidden.layout.tracks, shown.layout.tracks);
  assert.deepEqual(hidden.layout.notes, shown.layout.notes);
  assert.deepEqual(hidden.layout.ticks, []);
  assert.equal(hidden.layout.axisTitleY, undefined);
  assert.ok(hidden.height < shown.height);
});

test('manual ticks can derive positions from declared changes while invalid points stay located', async () => {
  const { timeTicks: _ticks, ...derived } = fixture;
  const { layout } = await render(derived);
  assert.deepEqual(layout.ticks.map(tick => tick.at), [0, 2.125, 8]);
  const bad = { ...fixture, timeTicks: [{ at: 9 }], notes: [{ track: 'outside', at: -1, label: 'out' }] };
  assert.deepEqual(validateModel(bad).diagnostics.map(({ code, path }) => [code, path]), [
    ['time-range', 'timeTicks.0.at'], ['unknown-track', 'notes.0.track'], ['time-range', 'notes.0.at'],
  ]);
});

test('Timing notes use one canonical carrier through the fluent builder', async () => {
  const builder = diagram('timing', { duration: 8, timeAxis: 'manual', timeTicks: [{ at: 4, label: 'exact tick' }] })
    .track('A', 'Observer', ['ready'], 'ready').note({ track: 'A', at: 4, label: 'record' });
  assert.equal((await render(builder)).svg, (await render(JSON.parse(JSON.stringify(builder)))).svg);
});
