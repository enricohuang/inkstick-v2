import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { analogRange, compileText, diagram, parseText, render, timingValueAt, validate } from '@inkstick/core';

const text = (...lines) => lines.join('\n');
const fixture = await readFile(new URL('../examples/timing-analog.ink', import.meta.url), 'utf8');

test('analog values interpolate between numeric setpoints from the actual window start', () => {
  const source = text('analog "Probe" as probe', '@-3', 'probe is -2', '@7', 'probe is 4', '@10');
  const model = parseText(source);
  const [track] = model.tracks;
  assert.deepEqual(track.states, []);
  assert.deepEqual(analogRange(track), { min: -2, max: 4 });
  assert.equal(timingValueAt(track, 2, model.startTime), 1);
  assert.equal(timingValueAt(track, 7, model.startTime), 4);
  assert.equal(timingValueAt(track, 10, model.startTime), 4);
});

test('both backends paint a continuous slope and attach messages at interpolated values', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout, svg } = await render(fixture, { renderer });
    const analog = layout.tracks[0];
    const [from, peak] = analog.points;
    assert.ok(peak.x > from.x && peak.y < from.y);
    assert.ok(Math.abs(layout.messages[0].from.y - (from.y + peak.y) / 2) < 1e-10);
    assert.ok(Math.abs(layout.messages[0].from.x - (from.x + peak.x) / 2) < 1e-10);
    assert.match(svg, /data-track="sensor" data-signal-mode="analog"/);
    assert.match(svg, /Measured trend/);
  }
});

test('analog height and declared range drive a separately measured set of amplitude ticks', async () => {
  const model = parseText(fixture);
  assert.deepEqual(model.tracks[0].range, { min: -10, max: 30 });
  assert.equal(model.tracks[0].ticks, 10);
  const { layout } = await render(model);
  const lane = layout.tracks[0];
  assert.equal(lane.analog.height, 150);
  assert.deepEqual(lane.states.map(row => row.name), ['-10', '0', '10', '20', '30']);
  assert.equal(lane.stateY['-10'] - lane.stateY['30'], 150);
});

test('inferred ranges retain zero and give a flat zero signal a nondegenerate span', () => {
  const withSample = n => parseText(text('analog A', '@0', 'A is ' + n, '@5')).tracks[0];
  assert.deepEqual(analogRange(withSample(3)), { min: 0, max: 3 });
  assert.deepEqual(analogRange(withSample(-3)), { min: -3, max: 0 });
  assert.deepEqual(analogRange(withSample(0)), { min: 0, max: 1 });
  const result = compileText(text('analog Reading as A', '@1', 'A is +3', '@2'));
  assert.equal(result.input.tracks[0].label, 'Reading');
  assert.equal(result.diagnostics[0].code, 'timing-analog-declaration-extension');
});

test('hidden canonical samples interrupt interpolation without removing time', async () => {
  const model = diagram('timing', { duration: 8 }).signal({ id: 'A', mode: 'analog', initial: 2 })
    .change('A', 2, { kind: 'hidden' }).change('A', 5, 8).change('A', 8, 4).build();
  const [track] = model.tracks;
  assert.equal(timingValueAt(track, 1), 2);
  assert.deepEqual(timingValueAt(track, 4), { kind: 'hidden' });
  assert.equal(timingValueAt(track, 6.5), 6);
  const { layout } = await render(model);
  const [left, right] = layout.tracks[0].traces;
  assert.ok(left.points.at(-1).x < right.points[0].x);
  assert.equal(left.points[0].y, left.points.at(-1).y);
  assert.notEqual(right.points[0].y, right.points.at(-1).y);
});

test('analog rejects malformed source values and canonical values outside or beyond its range', () => {
  const malformed = validate(text('analog "Probe" as A', '@0', '  A is "3"'));
  assert.equal(malformed.ok, false);
  assert.match(malformed.diagnostics[0].message, /must be finite numbers/);
  assert.deepEqual(malformed.diagnostics[0].location, { line: 3, column: 3 });
  const result = validate(text('analog "Probe" between 1 and 10 as A', '@0', 'A is 0', '@5'));
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].path, 'tracks.0.initial');
  const numericCategory = validate({ type: 'timing', duration: 1, tracks: [{ id: 'A', initial: 5 }] });
  assert.equal(numericCategory.diagnostics[0].code, 'signal-value');
});

test('invalid analog ruler budgets and track heights identify their source directives', () => {
  const dense = validate(text('analog "Probe" as A', 'A ticks num on multiple 0.001', '@0', 'A is 1', '@2'));
  assert.equal(dense.diagnostics[0].code, 'timing-budget');
  assert.equal(dense.diagnostics[0].path, 'tracks.0.ticks');
  assert.equal(dense.diagnostics[0].location.line, 2);
  const tooShort = validate(text('analog "Probe" as A', '  A is 3 pixels height', '@3', 'A is 1'));
  assert.equal(tooShort.diagnostics[0].path, 'tracks.0.height');
  assert.deepEqual(tooShort.diagnostics[0].location, { line: 2, column: 3 });
});

test('builder and compact syntax describe the same numeric ramp', async () => {
  const source = text('analog "Probe" between -2 and 8 as A', 'A ticks num on multiple 2', 'A is 180 pixels height',
    '@0', 'A is 2', '@5', 'A is 8', '@8');
  const authored = diagram('timing', { duration: 8 }).signal({
    id: 'A', label: 'Probe', mode: 'analog', range: { min: -2, max: 8 }, ticks: 2, height: 180, initial: 2,
  }).change('A', 5, 8);
  assert.deepEqual(parseText(source), authored.build());
  assert.equal((await render(source)).svg, (await render(authored)).svg);
});
