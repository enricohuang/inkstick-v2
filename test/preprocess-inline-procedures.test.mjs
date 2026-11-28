import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  compileText, createMemoryIncludeResolver, createMemoryLibraryResolver, parseText, preprocessText, preprocessTextAsync,
  rendererNames, renderSvg,
} from '../dist/index.js';
import { zipRecords } from './fixtures/zip-records.mjs';

const rows = (...lines) => lines.join('\n');
const inline = rows('!procedure $value($content)', '$content', '!endprocedure');
const emit = rows('!procedure $events()', 'queued', 'B --> A : reviewed', '!endprocedure');
const empty = rows('!procedure $audit()', '!log audited', '!endprocedure');
const run = (source, options) => {
  const result = preprocessText(source, options);
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  return result.value;
};

test('splices one procedure value within a diagram row and compiles it normally', () => {
  const source = rows(inline, 'A -> B : Inspect [$value("Parcel")] now');
  const expanded = 'A -> B : Inspect [Parcel] now';
  assert.equal(run(source).source, expanded);
  assert.deepEqual(parseText(source), parseText(expanded));
});

test('joins the caller prefix and suffix to the first and last emitted rows', async () => {
  const source = rows(emit, 'A -> B : Parcel $events() today');
  const expanded = 'A -> B : Parcel queued\nB --> A : reviewed today';
  assert.equal(run(source).source, expanded);
  for (const renderer of rendererNames)
    assert.equal(await renderSvg(source, { renderer }), await renderSvg(expanded, { renderer }));
});

test('expands the caller prefix and keeps the remainder after a procedure literal', () => {
  const source = rows(inline, '!$phase="Review"', 'A -> B : $phase $value("ready") $phase $value("old")');
  assert.equal(run(source).source, 'A -> B : Review ready $phase $value("old")');
});

test('executes a zero-row inline procedure once, warns and preserves surrounding text', () => {
  const source = rows(empty, 'A -> B : first $audit() second');
  const outcome = run(source, { sourceName: 'receipt.ink' });
  assert.equal(outcome.source, 'A -> B : first  second');
  assert.deepEqual(outcome.logs.map(log => log.text), ['audited']);
  assert.equal(outcome.diagnostics[0].code, 'preprocess-inline-empty');
  assert.deepEqual(outcome.diagnostics[0].location, { file: 'receipt.ink', line: 4, column: 16 });
  assert.match(outcome.diagnostics[0].hint, /own line/);
});

test('keeps a suffix containing dot or bracket text outside a procedure reference', () => {
  const source = rows(inline, 'A -> B : $value("ready").field[0]');
  assert.equal(run(source).source, 'A -> B : ready.field[0]');
});

test('retains JSON property access when a mixed overload selects a return function', () => {
  const source = rows(
    '!function $offer($record) !return $record',
    '!procedure $offer($label,$who)',
    '$who $label',
    '!endprocedure',
    'A -> B : $offer({"label":"Dock"}).label $offer("ready","Desk")',
  );
  assert.equal(run(source).source, 'A -> B : Dock Desk ready');
});

test('uses unquoted procedure arguments and defaults in inline calls', () => {
  const source = rows(
    '!unquoted procedure $label($owner,$name="review")',
    '$owner $name',
    '!endprocedure',
    'A -> B : [$label($owner=Desk west, $name=ready for handoff)]',
    'A -> B : [$label(Desk east)]',
  );
  assert.equal(run(source).source, 'A -> B : [Desk west ready for handoff]\nA -> B : [Desk east review]');
});

test('preserves caller and definition origins, including generated continuation rows', () => {
  const call = 'A -> B : 🚚 Parcel $events() today';
  const source = rows(emit, call);
  const outcome = run(source, { sourceName: 'dispatch.ink' });
  const [first, second] = outcome.lines;
  assert.deepEqual(first.location, { file: 'dispatch.ink', line: 5, column: 1 });
  assert.deepEqual(second.location.expansionTrace, [
    { file: 'dispatch.ink', line: 5, column: call.indexOf('$events') + 1 },
  ]);
  assert.equal(second.location.line, 3);
  const parsed = compileText(source, { sourceName: 'dispatch.ink' });
  assert.equal(parsed.sourceMap['events.0'].line, 5);
  assert.equal(parsed.sourceMap['events.1'].line, 3);
});

test('splices inline procedure output from an archive definitions module', () => {
  const bytes = zipRecords([{ name: 'kit/functions.ink', source: emit }]).bytes;
  const library = createMemoryLibraryResolver({ 'ops.zip': bytes });
  const source = rows('!import ops.zip', '!include kit/functions.ink', 'A -> B : Parcel $events() today');
  const outcome = run(source, { library, sourceName: 'root.ink' });
  assert.equal(outcome.lines[1].location.file, 'archive:///ops.zip/kit/functions.ink');
  assert.equal(outcome.lines[1].location.expansionTrace[0].line, 3);
  assert.equal(outcome.source, 'A -> B : Parcel queued\nB --> A : reviewed today');
});

test('does not evaluate another inline call in the preserved suffix', () => {
  const overwrite = rows('!procedure $unused()', '!log surprise', 'other', '!endprocedure');
  const source = rows(inline, overwrite, 'A -> B : $value("first") [$unused()]');
  const result = run(source);
  assert.deepEqual(result.logs, []);
  assert.equal(result.source, 'A -> B : first [$unused()]');
});

test('keeps inline argument evaluation and emitted rows consistent through async lookup', async () => {
  const include = createMemoryIncludeResolver({ 'status.json': '{"label":"ready"}' });
  const source = rows(inline, 'A -> B : first $value(%load_json("status.json").label) last');
  const seen = [];
  const asynchronous = await preprocessTextAsync(source, { include: async request => {
    seen.push(request.target);
    return include(request);
  } });
  assert.deepEqual(asynchronous.value, run(source, { include }));
  assert.deepEqual(seen, ['status.json']);
});

test('retains prior root output when an inline argument list is malformed', () => {
  const source = rows(inline, 'A -> B : prior', 'A -> B : [$value("pending"]');
  const result = preprocessText(source, { sourceName: 'partial.ink' });
  assert.equal(result.ok, false);
  assert.equal(result.partial.source, 'A -> B : prior');
  assert.equal(result.diagnostics[0].message, 'Mismatched argument delimiter.');
  assert.equal(result.diagnostics[0].location.line, 5);
});

test('charges generated and caller text to the existing output budget', () => {
  const source = rows(emit, 'A -> B : Parcel $events() today');
  const result = preprocessText(source, { limits: { outputCharacters: 40 } });
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].code, 'text-unsupported');
  assert.match(result.diagnostics[0].message, /character budget/);
});

test('bounds repeated inline zero-row warnings', () => {
  const noop = rows('!procedure $empty()', '!endprocedure');
  const source = rows(noop, '!$i=0', '!while $i<1001', 'A -> B : $empty() yes', '!$i=$i+1', '!endwhile');
  const result = preprocessText(source);
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].message, 'Preprocessing warning budget exceeded.');
  assert.equal(result.partial.diagnostics.length, 1000);
});
