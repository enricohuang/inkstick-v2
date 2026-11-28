import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, diagram, parseText, render, timingIntervals, timingStateLabel, timingValueAt, timingValueLabel, validate } from '@inkstick/core';

const text = (...lines) => lines.join('\n');
const fixture = await readFile(new URL('../examples/timing-uncertainty.ink', import.meta.url), 'utf8');
const ambiguous = (...states) => ({ kind: 'ambiguous', states });

test('two alternative states form one value, with chronological robust catalog order', () => {
  const source = text('robust A', '@2', 'A is {Shut,Moving}', '@6', 'A is Open', '@8');
  const model = parseText(source);
  assert.deepEqual(model.tracks[0].states, ['Open', 'Moving', 'Shut']);
  assert.deepEqual(timingValueAt(model.tracks[0], 3), ambiguous('Shut', 'Moving'));
  assert.deepEqual(timingIntervals(model.tracks[0], 6, 2)[0], { from: 2, to: 6, state: ambiguous('Shut', 'Moving') });
});

test('ambiguity fills the space between the possible rows and interrupts the single-state trace', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout, svg } = await render(fixture, { renderer });
    const [gate] = layout.tracks;
    const [prelude, middle, terminal] = gate.ambiguities;
    assert.equal(prelude.atBoundary, 'prelude');
    assert.ok(prelude.x + prelude.width < layout.xOrigin);
    assert.equal(middle.top, Math.min(gate.stateY.Moving, gate.stateY.Open) - 7);
    assert.equal(middle.height, Math.abs(gate.stateY.Moving - gate.stateY.Open) + 14);
    assert.equal(terminal.atBoundary, 'terminal');
    assert.equal(terminal.width, 8);
    assert.equal(terminal.x, layout.xOrigin + layout.plotWidth);
    assert.deepEqual(gate.traces.map(trace => trace.kind), ['state', 'state']);
    assert.match(svg, /data-timing-ambiguous="Moving,Open" data-timing-terminal="true"/);
  }
});

test('a binary brace value represents both levels regardless of its source pair names', async () => {
  const source = text('binary A', '@0', 'A is {One,Two}', '@5');
  assert.deepEqual(parseText(source).tracks[0].initial, ambiguous('low', 'high'));
  const { layout } = await render(source);
  assert.deepEqual(layout.tracks[0].ambiguities[0].states, ['low', 'high']);
});

test('ribbon source presents its first alternative and retains both names and the native solid fill', async () => {
  for (const mode of ['concise', 'rectangle']) {
    const source = text(mode + ' A', 'A is {Unset,Pending}', '@1', 'A is {Run,Wait}', '@4', 'A is Done');
    const [track] = parseText(source).tracks;
    assert.deepEqual(track.prelude, { state: { ...ambiguous('Unset', 'Pending'), label: 'Unset' }, style: { fill: 'solid' } });
    assert.deepEqual(track.initialStyle, { fill: 'solid' });
    const { layout, svg } = await render(source);
    assert.deepEqual(layout.tracks[0].ribbon.cells.map(({ lines }) => lines), [['Unset'], ['Run'], ['Done']]);
    assert.match(svg, /data-state="Run, Wait"[^>]*data-timing-ambiguous="Run,Wait"/);
  }
});

test('duplicates in brace source resolve to one state while malformed alternatives stay located', () => {
  const good = compileText(text('robust A', '@0', 'A is {Ready,Ready}', '@2'));
  assert.equal(good.ok, true);
  assert.equal(good.input.tracks[0].initial, 'Ready');
  assert.equal(good.diagnostics[0].code, 'timing-ambiguous-normalization');
  const bad = compileText(text('robust A', '@0', '  A is {Ready, Busy}'));
  assert.equal(bad.ok, false);
  assert.equal(bad.diagnostics[0].message, 'Malformed categorical brace value.');
  assert.deepEqual(bad.diagnostics[0].location, { line: 3, column: 8 });
});

test('JSON validates distinct alternatives, catalog membership and binary vocabulary', () => {
  const base = { type: 'timing', duration: 1, tracks: [{ id: 'A', mode: 'binary', states: ['low', 'high', 'other'] }] };
  const verdict = state => validate({ ...base, tracks: [{ ...base.tracks[0], initial: state }] }).diagnostics.map(row => row.code);
  assert.deepEqual(verdict(ambiguous('low', 'low')), ['duplicate-state']);
  assert.deepEqual(verdict(ambiguous('high', 'other')), ['signal-value']);
  assert.deepEqual(verdict(ambiguous('high', 'unknown')), ['unknown-state', 'signal-value']);
});

test('scenario builders carry optional sample fill and query exact state labels', async () => {
  const builder = diagram('timing', { duration: 4 }).signal({
    id: 'A', mode: 'robust', states: ['L', 'H'], stateLabels: { L: 'Below threshold', H: 'Above threshold' }, initial: 'L',
  }).change('A', 1, ambiguous('L', 'H'), { fill: 'solid', background: 'lightblue' });
  const track = builder.build().tracks[0];
  assert.equal(timingStateLabel(track, 'L'), 'Below threshold');
  assert.equal(timingValueLabel(track.changes[0].state, track), 'Below threshold, Above threshold');
  assert.deepEqual(timingIntervals(track, 4)[1].style, { fill: 'solid', background: 'lightblue' });
  const first = await render(builder);
  assert.equal(first.svg, (await render(builder.build())).svg);
  assert.equal(first.layout.tracks[0].ambiguities[0].style.background, 'lightblue');
});

test('an ambiguous snapshot preserves alternatives without fabricating a time interval', async () => {
  const source = text('robust A', '@5', 'A is {A,B}');
  const model = parseText(source);
  const { layout } = await render(source);
  assert.equal(model.duration, 0);
  assert.deepEqual(layout.tracks[0].intervals, []);
  assert.equal(layout.tracks[0].ambiguities[0].x, layout.xOrigin);
  assert.equal(layout.tracks[0].ambiguities[0].width, layout.plotWidth);
  assert.deepEqual(timingValueAt(model.tracks[0], 5), ambiguous('A', 'B'));
});
