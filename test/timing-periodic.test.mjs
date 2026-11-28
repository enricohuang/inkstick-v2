import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { clockCycleBounds, clockNeedsEnvelope, clockValueAt, diagram, maxClockPeriods,
  parseDiagram, render, timingIntervals, timingValueAt, validate } from '@inkstick/core';

const fixture = JSON.parse(await readFile(new URL('../examples/timing-periodic.json', import.meta.url), 'utf8'));
const signal = clock => ({ id: 'A', mode: 'clock', states: ['low', 'high'], initial: 'low', clock });
const input = (clock, duration = 12, startTime = 0) => ({ type: 'timing', duration, startTime, tracks: [signal(clock)] });
const track = clock => parseDiagram(input(clock)).tracks[0];

test('periodic phase uses the default half period and half-open boundaries', () => {
  const pulse = track({ period: 4 });
  assert.deepEqual([0, 1, 2, 3, 4, 5].map(at => clockValueAt(pulse, at)), ['high', 'high', 'low', 'low', 'high', 'high']);
  assert.equal(timingValueAt(pulse, 2), 'low');
  assert.equal(timingValueAt(pulse, 4), 'high');
});

test('a signed offset preserves boundaries on a negative time window', () => {
  const pulse = track({ period: 4, pulse: 1, offset: 2 });
  assert.deepEqual(clockCycleBounds(pulse, 12, -4), { first: -2, last: 2, periods: 4 });
  assert.deepEqual(timingIntervals(pulse, 12, -4).slice(0, 3), [
    { from: -4, to: -2, state: 'low' }, { from: -2, to: -1, state: 'high' }, { from: -1, to: 2, state: 'low' },
  ]);
});

test('an onset holds low before the first active phase even with an independent offset', () => {
  const pulse = track({ period: 4, pulse: 2, offset: 1, startsAt: 3 });
  assert.equal(clockValueAt(pulse, 1), 'low');
  assert.equal(clockValueAt(pulse, 5), 'high');
  assert.deepEqual(timingIntervals(pulse, 7), [
    { from: 0, to: 3, state: 'low' }, { from: 3, to: 5, state: 'low' }, { from: 5, to: 7, state: 'high' },
  ]);
});

test('zero and full pulses stay constant and a snapshot keeps a point value', async () => {
  const low = track({ period: 4, pulse: 0 });
  const high = track({ period: 4, pulse: 4 });
  assert.deepEqual(timingIntervals(low, 8), [{ from: 0, to: 8, state: 'low' }]);
  assert.deepEqual(timingIntervals(high, 8), [{ from: 0, to: 8, state: 'high' }]);
  const snapshot = input({ period: 4 }, 0, 5);
  const { layout } = await render(snapshot);
  assert.deepEqual(layout.tracks[0].intervals, []);
  assert.ok(layout.tracks[0].points.every(point => point.y === layout.tracks[0].stateY.high));
});

test('dense clock values stay queryable while full interval expansion is bounded', () => {
  const carrier = track({ period: 0.005 });
  assert.equal(maxClockPeriods, 2000);
  assert.equal(clockNeedsEnvelope(carrier, 20), true);
  assert.equal(clockCycleBounds(carrier, 20).periods, 4000);
  assert.equal(clockValueAt(carrier, 0.001), 'high');
  assert.equal(clockValueAt(carrier, 0.003), 'low');
  assert.throws(() => timingIntervals(carrier, 20), /exceeds 2000 periods/);
});

test('declarations validate pulse length, exact cycle bounds and authored-change conflicts', () => {
  const oversized = validate(input({ period: 4, pulse: 8 }));
  assert.deepEqual(oversized.diagnostics.map(({ code, path }) => [code, path]), [['clock-config', 'tracks.0.clock.pulse']]);
  const unsafe = validate(input({ period: 0.01, offset: -1e18 }));
  assert.equal(unsafe.diagnostics[0].path, 'tracks.0.clock.offset');
  const duplicate = input({ period: 2 });
  duplicate.tracks[0].changes = [{ at: 4, state: 'high' }];
  assert.equal(validate(duplicate).diagnostics[0].path, 'tracks.0.changes');
  assert.equal(validate(input(undefined)).diagnostics[0].path, 'tracks.0.clock');
});

test('both backends render the periodic staircase and the dense envelope separately', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout, svg } = await render(fixture, { renderer });
    const [sample, carrier] = layout.tracks;
    assert.ok(sample.points.some((point, index) => index > 0 && sample.points[index - 1].x === point.x && sample.points[index - 1].y !== point.y));
    assert.equal(carrier.intervals.length, 0);
    assert.ok(carrier.clockEnvelope.periods > maxClockPeriods);
    assert.match(svg, /data-clock-envelope="\d+" data-clock-period="0.004"/);
    assert.match(svg, /aria-label="Repeated clock:/);
  }
});

test('clock lanes use the same model from builder and JSON', async () => {
  const authored = diagram('timing', { duration: 12, startTime: 0 }).signal(signal({ period: 3, pulse: 1, startsAt: 2 }));
  const canonical = input({ period: 3, pulse: 1, startsAt: 2 });
  assert.deepEqual(authored.build(), parseDiagram(canonical));
  assert.equal((await render(authored)).svg, (await render(canonical)).svg);
});
