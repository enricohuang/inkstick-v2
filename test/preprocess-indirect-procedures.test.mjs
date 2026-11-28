import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  createMemoryIncludeResolver, createMemoryLibraryResolver, parseText, preprocessText, preprocessTextAsync,
} from '../dist/index.js';
import { zipRecords } from './fixtures/zip-records.mjs';

const lines = (...source) => source.join('\n');
const dispatch = lines(
  '!procedure $dispatch($parcel, $destination="Review")',
  'Intake -> Review : $parcel for $destination',
  'Review --> Intake : queued',
  '!endprocedure',
);
const label = lines('!procedure $label($name)', '$name', '!endprocedure');
const empty = lines('!procedure $empty()', '!log fired', '!endprocedure');
const expand = (source, options) => {
  const outcome = preprocessText(source, options);
  assert.equal(outcome.ok, true, JSON.stringify(outcome.diagnostics));
  return outcome.value;
};

test('invokes a standalone procedure using a computed name and produces canonical rows', () => {
  const source = lines(dispatch, '!$target="$dispatch"', '%invoke_procedure($target, "Parcel")');
  const expected = 'Intake -> Review : Parcel for Review\nReview --> Intake : queued';
  assert.equal(expand(source).source, expected);
  assert.deepEqual(parseText(source), parseText(expected));
});

test('splices a dynamically selected procedure into the authored row and preserves its suffix', () => {
  const procedure = lines('!procedure $progress($value)', '$value', 'B --> A : Reviewed', '!endprocedure');
  const call = 'A -> B : before %invoke_procedure("$progress", "queued").receipt';
  assert.equal(expand(lines(procedure, call)).source, 'A -> B : before queued\nB --> A : Reviewed.receipt');
});

test('applies the same defaults and overload choice as a direct call', () => {
  const short = lines('!procedure $dispatch($parcel)', 'A -> B : short $parcel', '!endprocedure');
  const source = lines(dispatch, short, '%invoke_procedure("$dispatch", "Parcel")',
    '%invoke_procedure("$dispatch", "Parcel", "Returns")');
  assert.equal(expand(source).source, 'A -> B : short Parcel\nIntake -> Review : Parcel for Returns\nReview --> Intake : queued');
});

test('evaluates dynamic arguments once and keeps their JSON value types', async () => {
  const lookup = createMemoryIncludeResolver({ 'manifest.json': '{"id":90071992547409937,"label":"Cargo"}' });
  const chosen = lines('!procedure $row($data,$count)', 'A -> B : $data.label $data.id $count', '!endprocedure');
  const input = lines(chosen, '%invoke_procedure("$row",%load_json("manifest.json"),%random(1,40))');
  const requests = [];
  const asyncResult = await preprocessTextAsync(input, { include: async request => {
    requests.push(request.target);
    return lookup(request);
  } });
  assert.equal(asyncResult.ok, true);
  assert.deepEqual(asyncResult.value, expand(input, { include: lookup }));
  assert.deepEqual(requests, ['manifest.json']);
  assert.match(asyncResult.value.source, /Cargo 90071992547409937 \d+$/);
});

test('reports a missing, unknown or value-only procedure target at the call', () => {
  for (const [call, message] of [
    ['%invoke_procedure()', 'Expected a procedure name.'],
    ['%invoke_procedure("$missing")', 'No matching $missing signature for these arguments.'],
    ['%invoke_procedure("$value")', '%invoke_procedure requires a source-emitting procedure.'],
  ]) {
    const source = lines('!function $value() !return 1', `A -> B : ${call}`);
    const result = preprocessText(source, { sourceName: 'dynamic.ink' });
    assert.equal(result.diagnostics[0].message, message);
    assert.deepEqual(result.diagnostics[0].location, { file: 'dynamic.ink', line: 2, column: 10 });
  }
});

test('limits dynamic procedure use to a source-emitting call position', () => {
  const assignment = preprocessText(lines(label, '!$var=%invoke_procedure("$label","Depot")'));
  assert.equal(assignment.diagnostics[0].message, 'A procedure invocation cannot be used as an expression value.');
  const nested = preprocessText(lines(label, 'A -> B : %invoke_procedure("$label", %invoke_procedure("$label","Depot"))'));
  assert.equal(nested.diagnostics[0].message, 'A procedure invocation cannot be used as an expression value.');
});

test('rejects keyword arguments at the builtin call without executing the procedure', () => {
  const message = lines('!procedure $row($name)', '!log unexpected', '$name', '!endprocedure');
  const result = preprocessText(lines(message, '%invoke_procedure("$row", $name="Depot")'));
  assert.equal(result.diagnostics[0].message, 'Builtin calls do not take keyword arguments.');
  assert.equal(result.logs, undefined);
});

test('preserves inline empty warnings and keeps standalone empty calls silent', () => {
  const source = lines(empty, '%invoke_procedure("$empty")',
    'A -> B : first %invoke_procedure("$empty") second');
  const result = expand(source);
  assert.equal(result.source, 'A -> B : first  second');
  assert.equal(result.diagnostics.length, 1);
  assert.equal(result.diagnostics[0].code, 'preprocess-inline-empty');
  assert.deepEqual(result.logs.map(log => log.text), ['fired', 'fired']);
});

test('leaves other calls in the inline remainder as literal text', () => {
  const source = lines(label, empty,
    'A -> B : %invoke_procedure("$label","first") %invoke_procedure("$empty")');
  const result = expand(source);
  assert.equal(result.source, 'A -> B : first %invoke_procedure("$empty")');
  assert.deepEqual(result.logs, []);
});

test('keeps physical archive definitions and dynamic caller origins', () => {
  const bytes = zipRecords([{ name: 'kit/actions.ink', source: dispatch }]).bytes;
  const library = createMemoryLibraryResolver({ 'actions.zip': bytes });
  const source = lines('!import actions.zip', '!include kit/actions.ink', '%invoke_procedure("$dispatch","Cargo")');
  const result = expand(source, { library, sourceName: 'workflow.ink' });
  assert.equal(result.lines[0].location.file, 'archive:///actions.zip/kit/actions.ink');
  assert.deepEqual(result.lines[0].trace, [{ file: 'workflow.ink', line: 3, column: 1 }]);
});

test('allows side-effect-only dynamic calls in a return function and refuses produced rows', () => {
  const value = target => lines('!function $value()', `%invoke_procedure("${target}","Dock")`, '!return 7', '!endfunction', 'A -> B : $value()');
  const emptyOne = empty.replace('$empty()', '$empty($ignored)');
  const result = expand(lines(emptyOne, value('$empty')));
  assert.deepEqual(result.logs.map(log => log.text), ['fired']);
  assert.equal(result.source, 'A -> B : 7');
  const emitting = preprocessText(lines(label, value('$label')));
  assert.equal(emitting.diagnostics[0].message, 'Return functions cannot emit diagram text.');
});

test('discovers the dynamic builtin and runs a nested dynamic source invocation', () => {
  const source = lines(label,
    '!procedure $outer($name)',
    'A -> B : %function_exists("%invoke_procedure")',
    'B -> A : %invoke_procedure("$label",$name)',
    '!endprocedure',
    '%invoke_procedure("$outer","Dock")',
  );
  assert.equal(expand(source).source, 'A -> B : 1\nB -> A : Dock');
});
