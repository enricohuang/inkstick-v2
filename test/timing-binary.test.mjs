import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, diagram, parseText, render, timingValueAt, validate } from '@inkstick/core';

const text = (...lines) => lines.join('\n');
const fixture = await readFile(new URL('../examples/timing-binary.ink', import.meta.url), 'utf8');

test('binary tracks default low and lower decimal-point coordinates to two fixed levels', () => {
  const model = parseText(text('binary A', '@-1', '@2.5', 'A is 1', '@5', 'A is LOW', '@7'));
  const track = model.tracks[0];
  assert.deepEqual(track.states, ['low', 'high']);
  assert.equal(track.initial, 'low');
  assert.equal(timingValueAt(track, 2.5), 'high');
  assert.equal(timingValueAt(track, 5), 'low');
});

test('binary source compares case-insensitive high and low and exact numeric words', () => {
  const result = compileText(text('BiNaRy A', '@0', 'A is HİGH', '@2', 'A is "hıgh"', '@4', 'A is " 1 "', '@6'));
  assert.equal(result.ok, true);
  assert.deepEqual(result.input.tracks[0].changes, [{ at: 2, state: 'high' }, { at: 4, state: 'low' }]);
  assert.equal(result.input.tracks[0].initial, 'high');
  assert.deepEqual(result.diagnostics.map(({ code }) => code), ['timing-binary-coercion']);
  assert.deepEqual(result.diagnostics[0].location, { line: 7, column: 6 });
  assert.deepEqual(result.diagnostics[0].endLocation, { line: 7, column: 11 });
});

test('binary native sentinels warn and fall low while canonical missing spans remain distinct', () => {
  const result = compileText(text('binary A', '@-2', 'A is {hidden}', '@0', 'A is {-}', '@1'));
  assert.equal(result.ok, true);
  assert.deepEqual(result.diagnostics.map(({ code }) => code), ['timing-binary-sentinel', 'timing-binary-sentinel']);
  assert.deepEqual(result.input.tracks[0].changes, [{ at: 0, state: 'low' }]);
  const model = diagram('timing', { duration: 6 }).signal({
    id: 'A', mode: 'binary', states: ['low', 'high'], initial: { kind: 'hidden' },
  }).change('A', 3, { kind: 'gap' }).build();
  assert.deepEqual(timingValueAt(model.tracks[0], 1), { kind: 'hidden' });
  assert.deepEqual(timingValueAt(model.tracks[0], 4), { kind: 'gap' });
});

test('binary track selection is explicit in participant-oriented source', () => {
  const unknown = compileText(text('binary A', '1 is 1'));
  assert.equal(unknown.ok, false);
  assert.match(unknown.diagnostics[0].message, /selected track/);
  const model = parseText(text('binary A', '@A', '1 is 1', '+3 is low'));
  assert.equal(model.tracks[0].initial, 'high');
  assert.deepEqual(model.tracks[0].changes, [{ at: 4, state: 'low' }]);
});

test('binary signal diagnostics distinguish malformed words and ignored paint', () => {
  const malformed = compileText(text('binary A', '@0', ' A is two words'));
  assert.equal(malformed.ok, false);
  assert.equal(malformed.diagnostics[0].message, 'Malformed binary state word.');
  assert.deepEqual(malformed.diagnostics[0].location, { line: 3, column: 7 });
  const ignored = compileText(text('binary A', '@0', 'A is high #blue', '@4'));
  assert.equal(ignored.ok, true);
  assert.equal(ignored.input.tracks[0].initial, 'high');
  assert.equal(ignored.diagnostics[0].code, 'timing-paint-ignored');
  assert.deepEqual(ignored.diagnostics[0].location, { line: 3, column: 11 });
});

test('canonical binary values are restricted even if an unknown state is catalogued', () => {
  const result = validate({
    type: 'timing', duration: 1, tracks: [{ id: 'A', mode: 'binary', states: ['low', 'high', 'third'], initial: 'third' }],
  });
  assert.equal(result.ok, false);
  assert.deepEqual(result.diagnostics.map(({ code, path }) => [code, path]), [['signal-value', 'tracks.0.initial']]);
});

test('two binary levels are ordered by signal height in both renderer backends', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout, svg } = await render(fixture, { renderer });
    const first = layout.tracks[0];
    assert.ok(first.stateY.high < first.stateY.low);
    assert.ok(first.points.some(point => point.y === first.stateY.high));
    assert.ok(first.points.some(point => point.y === first.stateY.low));
    assert.match(svg, /data-timing-prelude="true"/);
    assert.match(svg, /Relay engaged/);
    assert.match(svg, /Indicator/);
    assert.equal(layout.notes[1].lines.join(' '), 'Indicator should now be lit');
  }
});

test('builder and source agree on an ordinary binary track and its opening sample', async () => {
  const source = text('binary "Digit" as bit', '@0', 'bit is high', '@3', 'bit is low', '@8');
  const model = diagram('timing', { duration: 8 }).signal({
    id: 'bit', label: 'Digit', mode: 'binary', states: ['low', 'high'], initial: 'high',
  }).change('bit', 3, 'low');
  assert.equal((await render(source)).svg, (await render(model)).svg);
  assert.equal(parseText(fixture).notes[0].at, 5);
});
