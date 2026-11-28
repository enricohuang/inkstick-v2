import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  compileText, createMemoryIncludeResolver, createMemoryLibraryResolver, parseText, preprocessText, preprocessTextAsync,
  rendererNames, renderSvg,
} from '../dist/index.js';
import { zipRecords } from './fixtures/zip-records.mjs';

const lines = (...rows) => rows.join('\n');
const run = (source, options) => {
  const outcome = preprocessText(source, options);
  assert.equal(outcome.ok, true, JSON.stringify(outcome.diagnostics));
  return outcome.value;
};
const message = lines(
  '!procedure $pair($left,$right,$label="Ready")',
  '$left -> $right : $label',
  '$right --> $left : Confirmed',
  '!endprocedure',
);

test('emits multiple rows and lowers to the same canonical model as authored statements', () => {
  const authored = lines(message, '$pair("Intake","Dispatch")');
  const expected = 'Intake -> Dispatch : Ready\nDispatch --> Intake : Confirmed';
  assert.equal(run(authored).source, expected);
  assert.deepEqual(parseText(authored), parseText(expected));
});

test('preserves independent parameters and locals while allowing explicit global writes', () => {
  const authored = lines(
    '!$queue = "Root"',
    '!procedure $send($queue)',
    '!local $label = "Staged"',
    '!global $next = "Dispatch"',
    'A -> B : $queue $label',
    '!endprocedure',
    '  $send("Inside")',
    'A -> B : $queue $next $label',
  );
  assert.equal(run(authored).source, 'A -> B : Inside Staged\nA -> B : Root Dispatch $label');
});

test('uses defaults, exact keywords and compatible unquoted argument rules', () => {
  const authored = lines(
    '!unquoted procedure $send($dock,$status="ready")',
    'A -> B : $dock $status',
    '!endprocedure',
    '$send($status=awaiting review,$dock=Cargo desk)',
    '$send(routes/doors.ink)',
  );
  assert.equal(run(authored).source, 'A -> B : Cargo desk awaiting review\nA -> B : routes/doors.ink ready');
});

test('retains procedure body locations and both call sites on nested generated rows', () => {
  const authored = lines(
    '!procedure $nested($label)',
    'A -> B : $label',
    '!endprocedure',
    '!procedure $entry()',
    '$nested("Call")',
    '!endprocedure',
    '$entry()',
  );
  const location = { file: 'callable.ink' };
  const result = run(authored, { sourceName: location.file });
  assert.equal(result.source, 'A -> B : Call');
  const row = result.lines[0];
  assert.equal(row.location.line, 2);
  assert.deepEqual(row.trace, [
    { ...location, line: 7, column: 1 },
    { ...location, line: 5, column: 1 },
  ]);
  const parsed = compileText(authored, { sourceName: location.file });
  assert.equal(parsed.sourceMap['events.0'].line, 2);
  assert.deepEqual(parsed.sourceMap['events.0'].expansionTrace, row.trace);
});

test('registers a procedure from an archive and includes a sibling during execution', () => {
  const bytes = zipRecords([
    { name: 'kit/procedures.ink', source: '!procedure $transfer()\n!include body.ink\n!endprocedure' },
    { name: 'kit/body.ink', source: 'A -> B : Archived' },
  ]).bytes;
  const library = createMemoryLibraryResolver({ 'workflow.jar': bytes });
  const source = '!import workflow.jar\n!include kit/procedures.ink\n$transfer()';
  const result = run(source, { library, sourceName: 'root.ink' });
  assert.equal(result.source, 'A -> B : Archived');
  assert.equal(result.lines[0].location.file, 'archive:///workflow.jar/kit/body.ink');
  assert.deepEqual(result.lines[0].trace.map(location => location.file),
    ['root.ink', 'archive:///workflow.jar/kit/procedures.ink']);
});

test('selects the matching callable when a name has value and procedure overloads', () => {
  const source = lines(
    '!function $emit($x) !return $x+1',
    '!procedure $emit($x,$y)',
    'A -> B : $x $y',
    '!endprocedure',
    '$emit(4)',
    '$emit(4,7)',
  );
  assert.equal(run(source).source, '5\nA -> B : 4 7');
});

test('executes a zero-row standalone procedure without inserting blank source', () => {
  const source = lines('!procedure $audit()', '!log reviewed', '!endprocedure', '$audit()', 'A -> B : Ready');
  const outcome = run(source);
  assert.equal(outcome.source, 'A -> B : Ready');
  assert.deepEqual(outcome.logs.map(log => log.text), ['reviewed']);
});

test('permits a return function to call an empty procedure and rejects emitted rows', () => {
  const empty = lines('!procedure $audit()', '!log reviewed', '!endprocedure');
  const emit = lines('!procedure $audit()', 'A -> B : Generated', '!endprocedure');
  const call = lines('!function $f()', '$audit()', '!return "Ready"', '!endfunction', 'A -> B: $f()');
  const succeeded = run(lines(empty, call));
  assert.equal(succeeded.source, 'A -> B: Ready');
  assert.deepEqual(succeeded.logs.map(log => log.text), ['reviewed']);
  const failed = preprocessText(lines(emit, call), { sourceName: 'calls.ink' });
  const diagnostic = failed.diagnostics[0];
  assert.equal(diagnostic.message, 'Return functions cannot emit diagram text.');
  assert.equal(diagnostic.location.line, 5);
  assert.equal(diagnostic.expansionTrace[0].line, 8);
});

test('restricts assignment values and indirect return calls to return functions', () => {
  const direct = preprocessText(lines(message, '!$value=$pair("Intake","Dispatch")'), { sourceName: 'calls.ink' });
  assert.equal(direct.diagnostics[0].message, 'Text-emitting procedures and macros cannot be expression values.');
  assert.equal(direct.diagnostics[0].location.column, 9);
  const indirect = preprocessText(lines(message, '!$value=%call_user_func("$pair","Intake","Dispatch")'));
  assert.equal(indirect.diagnostics[0].message, '%call_user_func requires a return function.');
  assert.match(indirect.diagnostics[0].hint, /%invoke_procedure/);
});

test('diagnoses a return statement and an inline return declaration as invalid in a procedure', () => {
  const body = preprocessText(lines('!procedure $wrong()', '!return 1', '!endprocedure', '$wrong()'));
  assert.equal(body.diagnostics[0].message, '!return is only valid in a return function.');
  assert.equal(body.diagnostics[0].location.line, 2);
  const inline = preprocessText('!procedure $wrong() !return 1');
  assert.equal(inline.diagnostics[0].message, 'Only a return function can use an inline !return.');
});

test('retains earlier root output when the procedure fails before returning its rows', () => {
  const source = lines(
    '!procedure $fail()',
    'A -> B : Discarded row',
    '!assert 0 : "Stopped"',
    '!endprocedure',
    'A -> B : Retained row',
    '$fail()',
  );
  const result = preprocessText(source);
  assert.equal(result.ok, false);
  assert.equal(result.partial.source, 'A -> B : Retained row');
  assert.equal(result.diagnostics[0].message, 'Stopped');
  assert.equal(result.diagnostics[0].expansionTrace[0].line, 6);
});

test('protects a final procedure arity and accepts the spaced end marker', () => {
  const original = lines('!final procedure $attach()', '  A -> B : Installed', '!end procedure');
  assert.equal(run(lines(original, '   $attach()')).source, '  A -> B : Installed');
  const result = preprocessText(lines(original, '!procedure $attach()', '!endprocedure'));
  assert.equal(result.diagnostics[0].message, 'Final function $attach cannot be redefined.');
  assert.equal(result.diagnostics[0].location.line, 4);
});

test('bounds recursive procedures using the shared call depth limit', () => {
  const source = lines('!procedure $loop()', '$loop()', '!endprocedure', '$loop()');
  const result = preprocessText(source, { limits: { callDepth: 3 } });
  assert.equal(result.diagnostics[0].code, 'text-unsupported');
  assert.equal(result.diagnostics[0].message, 'Preprocessing call depth exceeded.');
  assert.equal(result.diagnostics[0].expansionTrace.length, 3);
});

test('keeps procedure scope during async data lookup and renders expanded output identically', async () => {
  const files = { 'routes.json': '{"label":"Incoming"}' };
  const include = createMemoryIncludeResolver(files);
  const source = lines(
    '!procedure $requests($desk)',
    '!$route=%load_json("routes.json")',
    '$desk -> Review : $route.label',
    '!endprocedure',
    '$requests("Dock")',
  );
  const asyncResult = await preprocessTextAsync(source, { include: async request => include(request) });
  assert.deepEqual(asyncResult, preprocessText(source, { include }));
  for (const renderer of rendererNames) {
    const withProcedure = await renderSvg(source, { renderer, preprocess: { include } });
    assert.equal(withProcedure, await renderSvg(asyncResult.value.source, { renderer }));
  }
});
