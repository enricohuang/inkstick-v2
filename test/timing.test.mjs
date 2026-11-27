import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { diagram, parseModel, render, rendererNames, timingIntervals, timingValueAt, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/timing.json', import.meta.url), 'utf8'));

test('Timing builder and canonical JSON use the same defaults and point references', async () => {
  const builder = diagram('timing', { title: example.title, startTime: -2, duration: 12, unit: 's' })
    .track('button', 'Call button', ['ready', 'pressed', 'acknowledged'], 'ready')
    .change('button', 0, 'pressed').change('button', 2, 'acknowledged')
    .signal(example.tracks[1]).message(example.messages[0])
    .constraint(example.constraints[0].from, example.constraints[0].to, example.constraints[0].label);
  assert.deepEqual(builder.build(), parseModel(example));
  assert.equal((await render(builder)).svg, (await render(example)).svg);
});

test('changes at closed time window boundaries select the value at that instant', () => {
  const { tracks: [button, car] } = parseModel(example);
  assert.equal(timingValueAt(button, -0.00001), 'ready');
  assert.equal(timingValueAt(button, 0), 'pressed');
  assert.equal(timingValueAt(car, 10), 'arrived');
  assert.deepEqual(timingIntervals(car, 12, -2), [
    { from: -2, to: 1, state: 'idle' }, { from: 1, to: 10, state: 'moving' },
  ]);
});

test('a zero-duration snapshot measures a value without adding an interval', async () => {
  const snapshot = parseModel({ type: 'timing', startTime: 6, duration: 0, tracks: [{
    id: 'sensor', states: ['off', 'on'], initial: 'off', changes: [{ at: 6, state: 'on' }],
  }] });
  const { layout } = await render(snapshot);
  const [track] = layout.tracks;
  assert.deepEqual(track.intervals, []);
  assert.deepEqual(track.points.map(point => point.y), [track.stateY.on, track.stateY.on]);
  assert.deepEqual(layout.ticks.map(tick => tick.at), [6]);
});

test('unrepresentable timing windows are rejected before layout', () => {
  for (const [startTime, duration] of [[Number.MAX_VALUE, Number.MAX_VALUE], [1e30, 1], [0, Number.MIN_VALUE]]) {
    const result = validateModel({ ...example, startTime, duration });
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].path, 'duration');
  }
});

test('malformed tracks retain the paths of unordered changes and unresolved states', () => {
  const malformed = structuredClone(example);
  malformed.tracks[0].changes[1] = { at: 0, state: 'ghost' };
  const result = validateModel(malformed);
  assert.deepEqual(result.diagnostics.map(({ code, path }) => [code, path]), [
    ['unknown-state', 'tracks.0.changes.1.state'], ['time-order', 'tracks.0.changes.1.at'],
  ]);
});

test('annotations share the same coordinate boundary and track identity checks', () => {
  const malformed = structuredClone(example);
  malformed.messages[0].to.track = 'caller';
  malformed.constraints[0].to.at = 11;
  assert.deepEqual(validateModel(malformed).diagnostics.map(({ code, path }) => [code, path]), [
    ['time-range', 'constraints.0.to.at'], ['unknown-track', 'messages.0.to.track'],
  ]);
});

for (const renderer of rendererNames) test(`shared timing ruler and annotations in ${renderer}`, async () => {
  const { layout, svg } = await render(example, { renderer });
  const [button, car] = layout.tracks;
  assert.equal(layout.messages[0].from.y, button.stateY.pressed);
  assert.equal(layout.messages[0].to.y, car.stateY.moving);
  assert.equal(layout.constraints[0].to.y, car.stateY.arrived);
  assert.equal(car.points.at(-1).x, layout.xOrigin + layout.plotWidth);
  assert.equal(car.points.at(-2).x, car.points.at(-1).x);
  assert.match(svg, /data-timing-message="0"/);
  assert.match(svg, /arrive within 10 s/);
  assert.equal(svg, (await render(example, { renderer })).svg);
});
