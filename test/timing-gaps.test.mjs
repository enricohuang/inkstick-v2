import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { diagram, render, timingIntervals, timingValueAt, validateModel } from '@inkstick/core';

const fixture = JSON.parse(await readFile(new URL('../examples/timing-gaps.json', import.meta.url)));
const gap = { kind: 'gap' };
const hidden = { kind: 'hidden' };
const signal = (updates = {}) => ({ id: 'A', states: ['ready'], initial: gap, ...updates });
const timing = (track, duration = 4) => ({ type: 'timing', duration, tracks: [track] });

test('canonical intervals preserve distinct gap and hidden values at their actual domains', () => {
  const result = validateModel(fixture);
  assert.equal(result.ok, true);
  const [track] = result.diagram.tracks;
  assert.deepEqual(timingIntervals(track, 18, 10).map(({ from, to, state }) => [from, to, state]), [
    [10, 12, gap], [12, 16, 'locked'], [16, 20, 'releasing'], [20, 23, hidden], [23, 26, 'locked'], [26, 28, gap],
  ]);
  assert.deepEqual(timingValueAt(track, 20), hidden);
  assert.equal(timingValueAt(track, 23), 'locked');
});

test('a gap splits solid trace geometry and hidden time leaves clear space in both backends', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout, svg } = await render(fixture, { renderer });
    const [door, inspector] = layout.tracks;
    assert.deepEqual(door.traces.map(trace => trace.kind), ['gap', 'state', 'state', 'gap']);
    const [leading, first, last, trailing] = door.traces;
    assert.equal(leading.points.at(-1).x, first.points[0].x);
    assert.ok(first.points.at(-1).x < last.points[0].x);
    assert.equal(last.points.at(-1).x, trailing.points[0].x);
    assert.equal(layout.messages[0].to.y, inspector.center);
    assert.match(svg, /data-timing-trace="gap"[^]*?stroke-dasharray="[0-9 ]+"/);
    for (const [, value] of svg.matchAll(/\b(?:x|y|cx|cy|width|height|d|points)="([^"]*)"/g)) {
      assert.doesNotMatch(value, /NaN|Infinity/);
    }
  }
});

test('a state assigned at the right boundary stays visible as an instant', async () => {
  const track = signal({ initial: hidden, changes: [{ at: 4, state: 'ready' }] });
  const { layout, svg } = await render(timing(track));
  assert.deepEqual(layout.tracks[0].points.map(point => point.x), [layout.xOrigin + layout.plotWidth]);
  assert.match(svg, /data-timing-trace="state"/);
});

test('empty known-state lanes can carry a bounded gap-only snapshot', async () => {
  const track = signal({ states: [] });
  const { layout } = await render(timing(track, 0));
  assert.equal(layout.tracks[0].intervals.length, 0);
  const [trace] = layout.tracks[0].traces;
  assert.equal(trace.kind, 'gap');
  assert.ok(trace.points[1].x > trace.points[0].x);
  assert.equal(trace.points[0].y, trace.points[1].y);
});

test('builder and JSON agree on explicit gap and hidden timing states', async () => {
  const build = diagram('timing', { duration: 4 }).track('A', 'Reader', ['ready'], gap)
    .change('A', 1, 'ready').change('A', 2, hidden);
  assert.equal((await render(build)).svg, (await render(JSON.parse(JSON.stringify(build)))).svg);
  assert.equal(validateModel(timing(signal({ initial: 'undefined state' }))).diagnostics[0].code, 'unknown-state');
});
