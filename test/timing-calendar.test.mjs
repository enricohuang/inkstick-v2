import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, formatTimingDate, formatTimingTime, normalizeTimingDate, parseText, render, timingDatePattern, timingWindow, validate } from '@inkstick/core';

const text = (...lines) => lines.join('\n');
const fixture = await readFile(new URL('../examples/timing-calendar.ink', import.meta.url), 'utf8');

test('civil days lower to UTC seconds and explicit duration retains its calendar origin', () => {
  const source = text('robust A', 'duration 172800', '@2024/02/29', 'A is Open', '@+86400', 'A is Closed');
  const model = parseText(source);
  const start = normalizeTimingDate(2024, 2, 29);
  assert.equal(start, 1709164800);
  assert.deepEqual(timingWindow(model), { from: start, to: start + 172800, duration: 172800 });
  assert.deepEqual(model.timeFormat, { kind: 'date' });
  assert.equal(model.unit, 's');
  assert.equal(model.tracks[0].changes[0].at, start + 86400);
});

test('the date domain takes precedence when elapsed coordinates are also present', () => {
  const model = parseText(text('robust A', '@1970/01/01', 'A is Start', '@0:10:00', 'A is End'));
  assert.deepEqual(model.timeFormat, { kind: 'date' });
  assert.equal(model.duration, 600);
  assert.equal(model.tracks[0].changes[0].at, 600);
});

test('Gregorian rollover warns at the actual source row and retains the normalized instant', () => {
  const source = text('robust A', '  @2024/02/30', 'A is Begun', '@2024/03/02');
  const result = compileText(source);
  assert.equal(result.ok, true);
  assert.equal(result.input.startTime, normalizeTimingDate(2024, 3, 1));
  assert.equal(result.diagnostics[0].code, 'timing-date-normalized');
  assert.match(result.diagnostics[0].message, /normalized to 2024-03-01/);
  assert.deepEqual(result.diagnostics[0].location, { line: 2, column: 3 });
});

test('date patterns keep calendar and week years, era, day and timezone fields distinct', () => {
  const endOfYear = normalizeTimingDate(2020, 12, 31);
  assert.equal(formatTimingDate(endOfYear, "yyyy / YYYY-'week'ww EEEE D u X"), '2020 / 2021-week01 Thursday 366 4 Z');
  assert.equal(formatTimingDate(endOfYear + 13 * 3600 + 5, "MMM d 'at' h:mm:ss a Z ''"), "Dec 31 at 1:00:05 PM +0000 '");
  assert.equal(formatTimingDate(normalizeTimingDate(8, 1, 1), 'yyyy G'), '0008 AD');
  assert.deepEqual(timingDatePattern("MM'/'dd"), [{ token: 'M', count: 2 }, { literal: '/' }, { token: 'd', count: 2 }]);
});

test('invalid pattern letters, unclosed literals, and clock patterns produce located diagnostics', () => {
  for (const [pattern, expected] of [['yyyy-qq', /Unknown date-format letter/], ["yyyy 'open", /Unclosed date-format literal/], ['XXXX', /at most three X/]]) {
    const result = compileText(text('robust A', '  use date format "' + pattern + '"', '@2024/02/29'));
    assert.equal(result.ok, false);
    assert.match(result.diagnostics[0].message, expected);
    assert.deepEqual(result.diagnostics[0].location, { line: 2, column: 3 });
  }
  const wrong = validate({ ...parseText(fixture), timeFormat: { kind: 'clock', pattern: 'MM/dd' } });
  assert.equal(wrong.diagnostics[0].path, 'timeFormat.pattern');
});

test('messages, duration constraints and highlights share civil-date coordinates', () => {
  const source = text('robust A', 'robust B', 'A@2020/06/01->B@2020/06/03:status',
    'A@2020/06/01 <-> @2020/06/02 : first day', 'highlight 2020/06/02 to 2020/06/04');
  const model = parseText(source);
  const start = normalizeTimingDate(2020, 6, 1);
  assert.equal(model.messages[0].to.at, start + 2 * 86400);
  assert.equal(model.constraints[0].to.at, start + 86400);
  assert.deepEqual(model.highlights, [{ from: start + 86400, to: start + 3 * 86400, label: '' }]);
});

test('both backends draw the example with calendar captions and anchor names', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout, svg } = await render(fixture, { renderer });
    assert.deepEqual(layout.ticks.map(({ label }) => label), ['Tue 2024-02-27', 'inspection', 'Fri 2024-03-01', 'Mon 2024-03-04']);
    assert.match(svg, /Fri 2024-03-01/);
    assert.match(svg, /data-timing-message="0"/);
  }
});

test('automatic date ticks use civil-sized steps and a numeric unit override remains independent', async () => {
  const source = text('robust A', 'unit days', '@2024/02/28', 'A is One', '@2024/03/02', 'A is Two');
  const model = parseText(source);
  assert.equal(model.unit, 'days');
  const { layout } = await render(model);
  assert.deepEqual(layout.ticks.map(({ label }) => label), ['02/28', '02/29', '03/01', '03/02']);
  assert.equal(formatTimingTime(model.startTime, model.timeFormat), '02/28');
});
