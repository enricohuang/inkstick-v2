import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  compileText, createMemoryIncludeResolver, parseDocumentSet, parseText, preprocessText,
  preprocessingCapabilities, render,
} from '@inkstick/core';

const source = await readFile(new URL('../examples/runtime-calendar.ink', import.meta.url), 'utf8');
const runtime = { now: 1710064800123, locale: 'de-DE', timeZone: 'America/New_York' };
const expand = (source, options) => {
  const result = preprocessText(source, options);
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  return result.value.source;
};

test('authored date functions expand before family detection and render like literal labels', async () => {
  const model = parseText(source);
  assert.equal(model.title, 'Service window on Sunday, Mar 10');
  assert.deepEqual(model.events.map(event => event.label), ['Scheduled for 06:00 EDT', 'Logged at 10:00 UTC']);
  for (const renderer of ['inkstick', 'excalidraw']) {
    assert.equal((await render(source, { renderer })).svg, (await render(model, { renderer })).svg);
  }
  assert.ok(preprocessingCapabilities.builtins.includes('%date'));
});

test('clock snapshots preserve date milliseconds and locale without changing now seconds', () => {
  const value = expand('%now() %date("EEEE yyyy-MM-dd HH:mm:ss.SSS X") %now()', { runtime });
  assert.equal(value, '1710064800 Sonntag 2024-03-10 06:00:00.123 -04 1710064800');
  assert.equal(expand('%date() %date("EEEE")', { runtime }), 'Sun Mar 10 06:00:00 EDT 2024 Sonntag');
  assert.equal(expand('%now() %date("ss.SSS")', { runtime: { now: -1 } }), '-1 59.999');
});

test('locale week-year and month-context fields preserve distinct public Java pattern meanings', () => {
  assert.equal(expand('%date("yyyy YYYY ww W", 1609459200)', { runtime: { locale: 'de-DE' } }), '2021 2020 53 0');
  assert.equal(expand('%date("MMMM LLLL EEEE", 1710064800, "UTC")', { runtime: { locale: 'ru-RU' } }), 'марта март воскресенье');
  assert.equal(expand('%date("HH:mm XXX",0,"Asia/Kolkata")', { runtime }), '05:30 +05:30');
});

test('only authored integers serve as explicit dates through variables, JSON fields and arithmetic', () => {
  const program = [
    '!$epoch = 1710064800', '!$alias = $epoch', '!$data = {"epoch":1710064800}',
    '%date("yyyy",$alias) %date("yyyy",$data.epoch) %date("yyyy","1710064800") %date("yyyy",$alias+1)',
  ].join('\n');
  assert.equal(expand(program), '2024 1970 1970 2024');
});

test('calendar expansion shares one clock across includes and resets for separate documents', () => {
  const originalNow = Date.now;
  let count = 0;
  Date.now = () => 1000 * ++count;
  try {
    const include = createMemoryIncludeResolver({ 'mid.ink': '%now() %date("ss")' });
    assert.equal(expand('%now()\n!include mid.ink\n%now()', { include }), '1\n1 01\n1');
    const packet = ['@startuml first', 'A -> B: %now()', '@enduml', '@startuml second',
      'A -> B: %now()', '@enduml'].join('\n');
    const documentSet = parseDocumentSet(packet);
    assert.deepEqual(documentSet.documents.map(item => item.diagram.events[0].label), ['2', '3']);
  } finally {
    Date.now = originalNow;
  }
});

test('invalid runtime values and date patterns report bounded errors at physical call sites', () => {
  for (const now of [1.5, NaN, 8_640_000_000_000_001]) {
    const result = compileText('A -> B: %now()', { runtime: { now } });
    assert.equal(result.diagnostics[0].code, 'text-syntax');
    assert.match(result.diagnostics[0].message, /epoch-millisecond integer/);
  }
  const module = 'A -> B: 😀 %date("yyyy Q", 0)';
  const result = compileText('!include mid.ink', {
    sourceName: 'root.ink', include: createMemoryIncludeResolver({ 'mid.ink': module }),
  });
  assert.equal(result.ok, false);
  assert.deepEqual(result.diagnostics[0].location, { file: 'mid.ink', line: 1, column: module.indexOf('%date') + 1 });
  assert.equal(result.diagnostics[0].expansionTrace[0].file, 'root.ink');
  assert.match(result.diagnostics[0].hint, /date letters/);
  const limited = preprocessText('%date("yyyy",0)', { limits: { outputCharacters: 3 } });
  assert.equal(limited.diagnostics[0].code, 'text-unsupported');
});

test('source runtime options only affect Timing display zones and generated text', () => {
  const input = ['title %date("EEEE",1710064800)', 'robust Lane', 'use date format "EEEE Z"', '@2024/03/11'].join('\n');
  const model = parseText(input, { runtime });
  assert.equal(model.title, 'Sonntag');
  assert.deepEqual(model.timeFormat, { kind: 'date', pattern: 'EEEE Z', timeZone: 'America/New_York' });
  assert.equal(Object.hasOwn(model, 'runtime'), false);
});

test('the CLI samples an injected clock and accepts localized date patterns', () => {
  const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
  const result = execFileSync(process.execPath, [cli, 'compile', '-', '--now', String(runtime.now),
    '--locale', runtime.locale, '--time-zone', runtime.timeZone], {
    input: 'A -> B: %now() %date("EEEE HH:mm:ss.SSS")', encoding: 'utf8',
  });
  assert.equal(JSON.parse(result).events[0].label, '1710064800 Sonntag 06:00:00.123');
});
