import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { clockCycleView, clockNeedsEnvelope, clockValueAt, compileText, parseModel, parseText, render, timingIntervals, timingValueAt, validate } from '@inkstick/core';

const text = (...lines) => lines.join('\n');
const fixture = await readFile(new URL('../examples/timing-clock.ink', import.meta.url), 'utf8');

test('a standalone source clock observes its period while drawing its whole view', async () => {
  const model = parseText('clock tick with period 3');
  assert.equal(model.startTime, 3);
  assert.equal(model.duration, 0);
  assert.deepEqual(model.tracks[0].clock, { period: 3, startsAt: 0, view: 'cycles' });
  const { layout } = await render(model);
  assert.deepEqual([layout.startTime, layout.endTime, layout.plotStartTime, layout.plotEndTime], [3, 3, 0, 4]);
  assert.equal(layout.tracks[0].clockCycles.paths.length, 2);
});

test('clock-cycle references use the period independently of offset and anchor names', () => {
  const model = parseText(fixture);
  assert.deepEqual(model.tracks[0].clock, { period: 4, pulse: 1, offset: 2, startsAt: 2, view: 'cycles' });
  assert.deepEqual(model.timeTicks, [{ at: 0, label: 'start' }, { at: 4 }, { at: 8, label: 'read' }, { at: 12 }, { at: 16 }]);
  assert.deepEqual(model.tracks[1].changes.map(({ at }) => at), [4, 8, 12]);
  assert.equal(model.notes[0].at, 8);
});

test('zero source pulse selects half period and explicit zero periodic pulse remains low', () => {
  const result = compileText(text('clock A with period 4 pulse 0', '@0', '@8'));
  assert.equal(result.ok, true);
  assert.equal(result.input.tracks[0].clock.pulse, 2);
  assert.equal(result.diagnostics[0].code, 'timing-clock-pulse-default');
  const wire = parseModel({ ...result.input, tracks: [{ ...result.input.tracks[0], clock: { period: 4, pulse: 0 } }] });
  assert.equal(clockValueAt(wire.tracks[0], 1), 'low');
});

test('raw zero-period clock stores its repeated stroke once and exposes an indeterminate value', async () => {
  const source = text('clock A with period 0', '@0', '@6');
  const track = parseText(source).tracks[0];
  assert.deepEqual(timingValueAt(track, 2), { kind: 'ambiguous', states: ['low', 'high'] });
  assert.throws(() => clockValueAt(track, 2), /no defined periodic phase/);
  assert.equal(clockCycleView(track, 6).repeated, 1000);
  const { svg, layout } = await render(source);
  assert.match(svg, /data-clock-repeated="1000"/);
  assert.equal(layout.tracks[0].clockCycles.paths.length, 1);
});

test('an overlong raw pulse preserves a returning cycle stroke without inventing a phase', () => {
  const track = parseText(text('clock A with period 3 pulse 5', '@0', '@12')).tracks[0];
  const [first] = clockCycleView(track, 12).paths;
  assert.deepEqual(first.map(({ at, state }) => [at, state]), [[0, 'low'], [0, 'high'], [5, 'high'], [5, 'low'], [3, 'low']]);
  assert.deepEqual(timingIntervals(track, 12), [{ from: 0, to: 12, state: { kind: 'ambiguous', states: ['low', 'high'] } }]);
});

test('a negative clock phase extends the plot without changing the semantic time window', async () => {
  const source = text('clock A with period 4 offset -3', '@0', '@12');
  const result = compileText(source);
  assert.equal(result.diagnostics[0].code, 'timing-clock-offset-extension');
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout, svg } = await render(source, { renderer });
    assert.deepEqual([layout.startTime, layout.endTime, layout.plotStartTime], [0, 12, -3]);
    assert.ok(layout.tracks[0].points.every(point => point.x >= layout.xOrigin));
    assert.match(svg, /data-clock-cycle-view="true"/);
  }
});

test('a raw clock at the exact stroke budget uses the measured envelope', async () => {
  const source = text('clock A with period 1', '@0', '@1999');
  const track = parseText(source).tracks[0];
  assert.equal(clockNeedsEnvelope(track, 1999), true);
  const { layout, svg } = await render(source);
  assert.ok(layout.tracks[0].clockEnvelope);
  assert.match(svg, /data-clock-envelope=/);
});

test('invalid clock parameters are located at their value token', () => {
  const result = compileText(text('clock tick with period abc', '@0'));
  assert.equal(result.ok, false);
  assert.match(result.diagnostics[0].message, /Clock period requires a numeric value/);
  assert.deepEqual(result.diagnostics[0].location, { line: 1, column: 24 });
});

test('unknown clock references, direct clock assignments and omitted periods are distinguished', () => {
  const prefix = 'clock tick with period 4';
  const query = compileText(text(prefix, '@missing*2'));
  assert.equal(query.diagnostics[0].code, 'text-syntax');
  assert.match(query.diagnostics[0].message, /not a declared timing clock/);
  assert.equal(compileText(text(prefix, '@1', 'tick is low')).diagnostics[0].code, 'text-unsupported');
  assert.equal(validate('clock tick').diagnostics[0].path, 'tracks.0.clock');
});

test('a clock with onset beyond the plotted window draws the low prefix only', async () => {
  const source = text('clock A with period 3 offset 20', '@0', '@5');
  const { layout } = await render(source);
  const lane = layout.tracks[0];
  assert.equal(lane.clockCycles.paths.length, 1);
  assert.ok(lane.points.every(point => point.y === lane.stateY.low));
  assert.equal(lane.points.at(-1).x, layout.xOrigin + layout.plotWidth);
});

test('manual time axes omit implicit clock periods outside an explicit duration', () => {
  const source = text('clock A with period 5', 'manual time-axis', 'duration 2', '@1');
  const model = parseText(source);
  assert.deepEqual(model.timeTicks, [{ at: 1 }]);
  assert.equal(model.duration, 2);
  const explicit = validate(source + '\n@A*1');
  assert.equal(explicit.diagnostics[0].path, 'timeTicks.1.at');
  assert.equal(explicit.diagnostics[0].location.line, 5);
});
