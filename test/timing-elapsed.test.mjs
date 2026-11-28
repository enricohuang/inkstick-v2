import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, formatTimingTime, parseText, render, timingWindow, timingX, validate } from '@inkstick/core';

const text = (...lines) => lines.join('\n');
const fixture = await readFile(new URL('../examples/timing-elapsed.ink', import.meta.url), 'utf8');

test('elapsed source preserves its first time with an explicit duration', () => {
  const model = parseText(text('robust A', 'duration 90', '@2:00:00', 'A is Started', '@+30', 'A is Passed'));
  assert.deepEqual(timingWindow(model), { from: 7200, to: 7290, duration: 90 });
  assert.deepEqual(model.timeFormat, { kind: 'clock' });
  assert.equal(model.unit, 's');
  assert.deepEqual(model.tracks[0].changes, [{ at: 7230, state: 'Passed' }]);
});

test('manual labels use named anchors or elapsed captions and keep an authored unit', async () => {
  const source = text('robust A', 'unit sec', 'manual time-axis', '@1:02:03 as :signal', 'A is Start', '@+5', 'A is End');
  const model = parseText(source);
  assert.equal(model.unit, 'sec');
  const { layout } = await render(model);
  assert.deepEqual(layout.ticks.map(({ at, label }) => [at, label]), [[3723, 'signal'], [3728, '1:02:08']]);
  assert.equal(layout.ticks[1].x, timingX(layout, 3728));
  assert.equal(formatTimingTime(-3661.8, { kind: 'clock' }), '-1:01:01');
});

test('point links recognize elapsed endpoint colons before the display separator', () => {
  const model = parseText(text('robust A', 'robust B', 'A@1:02:03->B@1:02:05:received: ready'));
  assert.deepEqual(model.messages, [{ from: { track: 'A', at: 3723 }, to: { track: 'B', at: 3725 }, label: 'received: ready' }]);
  assert.equal(model.duration, 2);
});

test('elapsed duration bounds and participant selections share numeric coordinates', () => {
  const source = text('robust A', '@A', '1:02:01 is First', '@1:02:01<->@1:02:05:wait', '+4 is Last');
  const diagram = parseText(source);
  assert.deepEqual(diagram.constraints, [{ from: { track: 'A', at: 3721 }, to: { track: 'A', at: 3725 }, label: 'wait' }]);
  assert.deepEqual(diagram.tracks[0].changes, [{ at: 3725, state: 'Last' }]);
});

test('rollover warnings retain origin and fractional elapsed tokens remain unsupported', () => {
  const result = compileText('!include time.ink', {
    include: () => ({ id: 'time.ink', source: text('robust A', '  @1:75:00', 'A is Started', '@+20') }),
  });
  assert.equal(result.ok, true);
  assert.equal(result.input.startTime, 8100);
  const [warn] = result.diagnostics;
  assert.deepEqual([warn.code, warn.location.file, warn.location.line, warn.location.column], ['timing-clock-normalized', 'time.ink', 2, 3]);
  const fractional = validate(text('robust A', '@1:02:01.5', 'A is Started'));
  assert.equal(fractional.diagnostics[0].code, 'text-unsupported');
});

test('both backends draw the runnable elapsed fixture with matching semantic endpoint positions', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout, svg } = await render(fixture, { renderer });
    assert.equal(layout.startTime, 3720);
    assert.equal(layout.messages[0].to.x, timingX(layout, 3745));
    assert.equal(layout.constraints[0].to.x, timingX(layout, 3790));
    assert.match(svg, /1:02:20/);
    assert.match(svg, /data-timing-message="0"/);
  }
});

test('automatic elapsed tick spacing carries seconds rather than decimal stamps', async () => {
  const source = text('robust A', '@1:00:00', 'A is Start', '@1:20:00', 'A is End');
  const { layout } = await render(source);
  assert.deepEqual(layout.ticks.map(({ label }) => label), [
    '1:00:00', '1:03:20', '1:06:40', '1:10:00', '1:13:20', '1:16:40', '1:20:00',
  ]);
});
