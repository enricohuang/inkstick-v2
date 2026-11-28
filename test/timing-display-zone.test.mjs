import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  compileText, createMemoryIncludeResolver, diagram, formatTimingDate, formatTimingTime,
  parseDocumentSet, parseText, parseTextAsync, render, validate,
} from '@inkstick/core';

const source = [
  '@startuml', 'robust Rounds', 'manual time-axis', 'use date format "EEEE HH:mm Z"',
  '@2024/03/09', 'Rounds is Due', '@2024/03/11', 'Rounds is Done', '@enduml',
].join('\n');
const options = { runtime: { timeZone: 'America/New_York' } };
const example = JSON.parse(await readFile(new URL('../examples/timing-display-zone.json', import.meta.url), 'utf8'));
const labels = ['Fri 2024-03-08 19:00 -0500', 'Sat 2024-03-09 19:00 -0500', 'Sun 2024-03-10 20:00 -0400'];

test('an explicit zone changes day and hour captions across daylight saving and preserves geometry coordinates', async () => {
  const utc = parseText(source);
  const model = parseText(source, options);
  const { timeZone, ...format } = model.timeFormat;
  assert.equal(timeZone, 'America/New_York');
  assert.deepEqual({ ...model, timeFormat: format }, utc);
  assert.deepEqual(parseText(source, { runtime: { timeZone: 'UTC' } }), utc);
  const a = await render(utc), b = await render(model);
  assert.deepEqual(a.layout.ticks.map(t => t.at), b.layout.ticks.map(t => t.at));
  assert.deepEqual(b.layout.ticks.map(t => t.label), ['Friday 19:00 -0500', 'Sunday 20:00 -0400']);
});

test('date fields follow the displayed civil day and Java ISO offset widths', () => {
  const at = 1710115200;
  const pattern = 'yyyy-MM-dd EEEE D H:mm z Z X XX XXX';
  assert.equal(formatTimingDate(at, pattern, { timeZone: 'Asia/Kolkata' }),
    '2024-03-11 Monday 71 5:30 IST +0530 +05 +0530 +05:30');
  assert.equal(formatTimingDate(at, pattern, { timeZone: 'America/New_York' }),
    '2024-03-10 Sunday 70 20:00 EDT -0400 -04 -0400 -04:00');
});

test('Timing captions remain English when the reader receives a different locale', () => {
  const model = parseText(source, { runtime: { ...options.runtime, locale: 'de-DE' } });
  assert.deepEqual(model, parseText(source, options));
  assert.equal(formatTimingTime(model.startTime, model.timeFormat), 'Friday 19:00 -0500');
});

test('the source option survives sync includes, async includes and independent document sets', async () => {
  const module = source.split('\n').slice(1, -1).join('\n');
  const wrapped = '@startuml\n!include calendar.ink\n@enduml';
  const include = createMemoryIncludeResolver({ 'calendar.ink': module });
  const expected = parseText(source, options);
  assert.deepEqual(parseText(wrapped, { ...options, include }), expected);
  assert.deepEqual(await parseTextAsync(wrapped, { ...options, include: async request => include(request) }), expected);
  assert.deepEqual(parseDocumentSet(source + '\n' + source, options).documents.map(d => d.diagram), [expected, expected]);
});

test('zone syntax errors are located and elapsed or numeric source keeps its existing time format', () => {
  const bad = compileText(source, { runtime: { timeZone: 'Unknown/Place' } });
  assert.equal(bad.ok, false);
  assert.equal(bad.diagnostics[0].location.line, 1);
  assert.match(bad.diagnostics[0].message, /IANA zone/);
  for (const format of [{ ...example.timeFormat, timeZone: 'Unknown/Place' }, { kind: 'clock', timeZone: 'Asia/Tokyo' }]) {
    const result = validate({ ...example, timeFormat: format });
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].path, 'timeFormat.timeZone');
    assert.ok(result.diagnostics[0].hint);
  }
  for (const value of ['@0', '@2:05:00']) {
    const elapsed = 'robust Rounds\n' + value + '\nRounds is Due';
    assert.deepEqual(parseText(elapsed, options), parseText(elapsed));
  }
});

test('canonical JSON and the builder render the runnable example with the same captions', async () => {
  const { version, type, tracks, ...config } = example;
  const builder = diagram(type, config);
  tracks.forEach(track => builder.signal(track));
  for (const renderer of ['inkstick', 'excalidraw']) {
    const actual = await render(example, { renderer });
    assert.equal((await render(builder, { renderer })).svg, actual.svg);
    assert.deepEqual(actual.layout.ticks.map(tick => tick.label), labels);
    for (const { label, caption } of actual.layout.ticks) {
      assert.equal(caption.lines.join(' '), label);
      for (const line of caption.lines) assert.ok(actual.svg.includes('>' + line + '</text>'));
    }
  }
});

test('CLI compilation and rendering use the explicit zone independently of the process TZ', async () => {
  const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
  const invoke = (...args) => execFileSync(process.execPath, [cli, ...args, '--time-zone', 'America/New_York'], {
    input: source, encoding: 'utf8', env: { ...process.env, TZ: 'Pacific/Auckland' },
  });
  assert.deepEqual(JSON.parse(invoke('compile', '-')), parseText(source, options));
  assert.equal(invoke('render', '-', '--format', 'svg'), (await render(source, { preprocess: options })).svg);
});
