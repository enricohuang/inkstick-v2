import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compileText, createMemoryIncludeResolver, preprocessText, preprocessTextAsync } from '../dist/index.js';

const header = '!unquoted function $text($value) !return $value';
const input = (expression, declarations = header) => `${declarations}\nA -> B : ${expression}`;
const expanded = (source, options) => {
  const result = preprocessText(source, options);
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  return result.value.source;
};

test('uses simple unquoted words and multiword document text', () => {
  assert.equal(expanded(input('$text(Desk) $text(Review desk)')), 'A -> B : Desk Review desk');
  assert.equal(compileText(input('$text(Review desk)')).input.events[0].label, 'Review desk');
});

test('keeps unbound path punctuation, hyphens and literal extensions', () => {
  assert.equal(expanded(input('$text(cache/queue.ink) $text(next-stage) $text(file.format)')),
    'A -> B : cache/queue.ink next-stage file.format');
  assert.equal(expanded(input('$text(./archive/routes.ink) $text(C:\\Archive\\desk)')),
    'A -> B : ./archive/routes.ink C:\\Archive\\desk');
});

test('still evaluates typed arithmetic and object expressions', () => {
  const source = input('$text(6+4) $text(left/right) $text({"tag":"ready","id":90071992547409937}).id',
    `!left=6\n!right=2\n${header}`);
  assert.equal(expanded(source), 'A -> B : 10 3 90071992547409937');
});

test('distinguishes quoted comma content and balanced unquoted decorations', () => {
  assert.equal(expanded(input('$text("Desk, rail") $text(Cargo [east, west]) $text(Desk: ready)')),
    'A -> B : Desk, rail Cargo [east, west] Desk: ready');
});

test('interpolates variables and calls inside a multiword authored argument', () => {
  const source = input('$text(assigned $stage from %filename())', `!$stage="Review"\n${header}`);
  assert.equal(expanded(source, { sourceName: 'workflow/diagram.ink' }), 'A -> B : assigned Review from diagram.ink');
});

test('supports keywords, defaults and exact name matching in unquoted signatures', () => {
  const declaration = '!unquoted function $apply($desk, $state="ready") !return $desk + " " + $state';
  const source = input('$apply($state=awaiting dispatch, $desk=Review desk) $apply(Intake desk)', declaration);
  assert.equal(expanded(source), 'A -> B : Review desk awaiting dispatch Intake desk ready');
});

test('uses unquoted text only if the selected overload permits it', () => {
  const declarations = '!function $text($value) !return $value\n' +
    '!unquoted function $text($value,$suffix) !return $value + " " + $suffix';
  assert.equal(expanded(input('$text(Review desk, next queue)', declarations)), 'A -> B : Review desk next queue');
  const failed = preprocessText(input('$text(Review desk)', declarations));
  assert.equal(failed.diagnostics[0].message, 'Unexpected expression token.');
  assert.equal(failed.diagnostics[0].location.line, 3);
});

test('supports final plus unquoted in either declaration order', () => {
  for (const flags of ['final unquoted', 'unquoted final']) {
    const declaration = `!${flags} function $text($value) !return $value`;
    assert.equal(expanded(input('$text(Review desk)', declaration)), 'A -> B : Review desk');
    const failed = preprocessText(`${declaration}\n!function $text($value) !return "changed"`);
    assert.equal(failed.diagnostics[0].message, 'Final function $text cannot be redefined.');
  }
});

test('keeps ordinary typed arguments and resource results when unquoted', async () => {
  const include = createMemoryIncludeResolver({ 'data/routes.json': '{"name":"Ready"}' });
  const source = input('$load(data/routes.json)', '!unquoted function $load($path) !return %load_json($path).name');
  const trace = [];
  const result = await preprocessTextAsync(source, { include: async request => {
    trace.push(request.target);
    return include(request);
  } });
  assert.deepEqual(trace, ['data/routes.json']);
  assert.equal(result.value.source, 'A -> B : Ready');
});

test('fails at a malformed argument delimiter before executing the call', () => {
  const authored = input('$text(Release [west, east})');
  const result = preprocessText(authored, { sourceName: 'ports.ink' });
  const error = result.diagnostics[0];
  assert.equal(error.message, 'Mismatched argument delimiter.');
  assert.deepEqual(error.location, { file: 'ports.ink', line: 2, column: authored.split('\n')[1].indexOf('}') + 1 });
});

test('preserves the location of an error while expanding the fallback text', () => {
  const line = 'A -> B : $text(Deck ready %file_exists())';
  const result = preprocessText(header + '\n' + line, { sourceName: 'ports.ink' });
  const error = result.diagnostics[0];
  assert.equal(error.message, 'Invalid argument count for %file_exists.');
  assert.deepEqual(error.location, { file: 'ports.ink', line: 2, column: line.indexOf('%file_exists') + 1 });
});

test('does not mask runtime errors in well-formed expressions', () => {
  const bad = preprocessText(input('$text(1 / 0)'));
  assert.equal(bad.diagnostics[0].message, 'Division by zero.');
  const missing = preprocessText(input('$text(missing(2))'));
  assert.equal(missing.diagnostics[0].code, 'text-unsupported');
  assert.equal(missing.diagnostics[0].message, 'Preprocessing function missing is not implemented or defined.');
});

test('constrains the number of scanned arguments before each function invocation', () => {
  const many = Array.from({ length: 65 }, () => 'next stage').join(',');
  const tooMany = preprocessText(input(`$text(${many})`));
  assert.equal(tooMany.diagnostics[0].code, 'text-unsupported');
  assert.equal(tooMany.diagnostics[0].message, 'Call exceeds 64 arguments.');
});

test('binds explicit unquoted arguments before evaluating typed defaults', () => {
  const source = input('$text(Depot rail)', '!unquoted function $text($value,$label=$value+" loaded") !return $label');
  assert.equal(expanded(source), 'A -> B : Depot rail loaded');
});
