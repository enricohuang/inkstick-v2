import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, parseDocumentSet, parseText, render, timingValueAt, validate } from '@inkstick/core';

const text = (...lines) => lines.join('\n');
const fixture = await readFile(new URL('../examples/timing-categorical.ink', import.meta.url), 'utf8');

test('quoted robust tracks infer state rows from the normalized time order', () => {
  const source = text('robust "Boiler status" as boiler', '@12.5', 'boiler is "On line"', '@-2.5', 'boiler is Idle', '@15');
  const result = compileText(source);
  assert.equal(result.ok, true);
  assert.equal(result.input.startTime, -2.5);
  assert.equal(result.input.duration, 17.5);
  assert.deepEqual(result.input.tracks, [
    { id: 'boiler', mode: 'robust', label: 'Boiler status', states: ['On line', 'Idle'], initial: 'Idle', changes: [{ at: 12.5, state: 'On line' }] },
  ]);
  assert.deepEqual(result.sourceMap.startTime, { line: 4, column: 1 });
  assert.deepEqual(result.sourceMap['tracks.0.changes.0.at'], { line: 3, column: 1 });
});

test('first assignment at a timestamp wins and reports the discarded physical line', () => {
  const source = text('robust Gate', '@4', 'Gate is armed', '  Gate is ignored', '@9');
  const result = compileText(source);
  assert.equal(result.ok, true);
  assert.equal(result.input.tracks[0].initial, 'armed');
  assert.deepEqual(result.input.tracks[0].states, ['armed']);
  assert.equal(result.diagnostics[0].code, 'timing-duplicate');
  assert.deepEqual(result.diagnostics[0].location, { line: 4, column: 3 });
});

test('the display prelude ends before the window and leaves the first sample independent', async () => {
  const diagram = parseText(fixture);
  assert.equal(diagram.type, 'timing');
  assert.equal(diagram.startTime, -2.5);
  assert.equal(diagram.duration, 10.5);
  assert.equal(timingValueAt(diagram.tracks[0], -2.5), 'Running');
  assert.deepEqual(diagram.tracks[0].prelude, { state: 'Idle' });
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout, svg } = await render(diagram, { renderer });
    const [before, end] = layout.tracks[0].prelude.points;
    assert.ok(layout.stateLabelX < before.x && before.x < end.x && end.x < layout.xOrigin);
    assert.equal(before.y, layout.tracks[0].stateY.Idle);
    assert.equal(layout.tracks[0].points[0].y, layout.tracks[0].stateY.Running);
    assert.equal([...svg.matchAll(/data-timing-prelude="true"/g)].length, 2);
  }
});

test('explicit catalogs keep their row order and quote aliases retain display origins', () => {
  const source = text('robust "Fan" as fan', 'fan has Still, Fast', 'fan has "__Slow__" as Slow', '@2', 'fan is Slow', '@5', 'fan is Fast');
  const result = compileText(source);
  assert.equal(result.ok, true);
  assert.equal(result.input.textFormat, 'creole');
  assert.deepEqual(result.input.tracks[0].states, ['Still', 'Fast', 'Slow']);
  assert.deepEqual(Object.entries(result.input.tracks[0].stateLabels), [['Slow', '__Slow__']]);
  assert.deepEqual(result.sourceMap['tracks.0.stateLabels.Slow.$display.0'], { line: 3, column: 10 });
});

test('positive absolute cursors with explicit duration retain a zero-based window', () => {
  const diagram = parseText(text('diagram timing', 'robust Lamp', '@3', 'Lamp is Lit', 'duration 9', 'unit us'));
  assert.equal(diagram.startTime, undefined);
  assert.equal(diagram.duration, 9);
  assert.equal(diagram.unit, 'us');
  assert.deepEqual(diagram.tracks[0].initial, { kind: 'hidden' });
  assert.deepEqual(diagram.tracks[0].changes, [{ at: 3, state: 'Lit' }]);
});

test('bare initial, empty, and hidden robust signals retain distinct source meanings', () => {
  const snapshot = parseText(text('robust Sensor', 'Sensor is Offline', 'robust Unset'));
  assert.equal(snapshot.duration, 0);
  assert.deepEqual(snapshot.tracks[0].prelude, { state: 'Offline' });
  assert.deepEqual(snapshot.tracks[1].initial, { kind: 'hidden' });
  assert.equal(snapshot.tracks[1].label, '');
  const track = parseText(text('robust Sensor', '@0', 'Sensor is {hidden}', '@4', 'Sensor is {-}')).tracks[0];
  assert.deepEqual(track.initial, { kind: 'hidden' });
  assert.deepEqual(track.changes, [{ at: 4, state: '{-}' }]);
});

test('wrapped failures and windows use physical source lines', () => {
  const source = text('@startuml', '  robust Box', '@7', '   Wrong is Ready', '@enduml');
  const failure = validate(source);
  assert.equal(failure.ok, false);
  assert.equal(failure.diagnostics[0].code, 'text-syntax');
  assert.deepEqual(failure.diagnostics[0].location, { line: 4, column: 4 });
  const outside = validate(text('diagram timing', 'robust Box', 'duration 2', '@5', '  Box is Late'));
  assert.equal(outside.ok, false);
  assert.equal(outside.diagnostics[0].code, 'time-range');
  assert.deepEqual(outside.diagnostics[0].location, { line: 5, column: 3 });
});

test('document sets route Timing independently of Class and Sequence names', () => {
  const packet = text('@startuml', 'class Reading {', '  robust trait', '}', '@enduml',
    '@startuml', 'robust "Door" as a.b', 'robust _track_1', '@0', 'a.b is open', '@enduml',
    '@startuml', 'participant Clock', 'Clock  -> Watcher : reply', '@enduml');
  const result = parseDocumentSet(packet);
  const items = result.documents.map(({ diagram }) => diagram);
  assert.deepEqual(items.map(diagram => diagram.type), ['class', 'timing', 'sequence']);
  assert.deepEqual(items[1].tracks.map(track => track.id), ['_track_2', '_track_1']);
});
