import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { parseText, preprocessText, preprocessTextAsync, renderSvg } from '@inkstick/core';

const example = await readFile(new URL('../examples/preprocess-json-history.ink', import.meta.url), 'utf8');
const data = '!$d = {"9":"north","lane":"old","2":"south","lane":"new","null":null}';
const source = (...rows) => [data, ...rows].join('\n');

function expand(value, options) {
  const result = preprocessText(value, options);
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  return result.value.source;
}

test('object edits leave input and aliases unchanged and expose the last matching value', () => {
  const input = source('!$alias = $d', '!$with = %json_add($d, "lane", "closed")',
    '!$without = %json_remove($with, "lane")', '!$original = %json_remove($without, "lane")',
    'A -> B: $d.lane $alias.lane $with.lane $without.lane $original.lane',
    'B --> A: %get_json_keys($with) %get_json_keys($without)');
  assert.equal(expand(input), 'A -> B: new new closed new old\n' +
    'B --> A: ["9","lane","2","lane","null","lane"] ["9","lane","2","lane","null"]');
});

test('keys use display text for edits, including own prototype-like keys and null', () => {
  const input = source('!$with = %json_add($d, 9, "port")', '!$with = %json_add($with, "__proto__", "own")',
    '!$without = %json_remove($with, %str2json("null"))',
    'A -> B: $without $with[9] %json_key_exists($without,"__proto__") %json_key_exists($without,"null")');
  assert.equal(expand(input), 'A -> B: {"9":"north","lane":"old","2":"south","lane":"new",' +
    '"9":"port","__proto__":"own"} port 1 0');
});

test('array operations distinguish zero-based source integers from JSON or string indices', () => {
  const input = ['!$a = ["x",2,"z"]', '!$edited = %json_add($a, "last", "ignored")',
    '!$index = %str2json("1")', '!$indexByEdit = %json_add([], 1)',
    'A -> B: %json_remove($edited,1) $edited $a',
    'B --> A: %json_remove($a,$index) %json_remove($a,$indexByEdit[0]) %json_remove($a,"1")',
    'A -> B: %json_remove($a,-1) %json_remove($a,31)'];
  assert.equal(expand(input.join('\n')), 'A -> B: ["x","z","last"] ["x",2,"z","last"] ["x",2,"z"]\n' +
    'B --> A: ["x",2,"z"] ["x",2,"z"] ["x",2,"z"]\nA -> B: ["x",2,"z"] ["x",2,"z"]');
});

test('explicit scalar edits preserve type and exact spelling without imposing container behavior', () => {
  const input = [`!$s = %str2json('"room"')`, '!$n = %str2json("1.00e+4")',
    '!$b = %str2json("false")', '!$z = %str2json("null")',
    'A -> B: %json_remove($s,1) %json_add($n,1) %json_remove($b,1) %json_add($z,1)',
    'B --> A: %size(%json_add($s,1)) %get_json_type(%json_remove($z,1))'];
  assert.equal(expand(input.join('\n')), 'A -> B: room 1.00e+4 false null\nB --> A: 0 json');
});

test('inserted strings retain data provenance through iteration and expose text by index', () => {
  const input = ['!$a = %json_add(["door"], "dock")', '!foreach $item in $a',
    'A -> B: %size($item) $item', '!endfor', 'B --> A: %size($a[1])'];
  assert.equal(expand(input.join('\n')), 'A -> B: 0 door\nA -> B: 0 dock\nB --> A: 4');
});

test('inserted integers preserve arithmetic, truth, and the JSON argument boundary', () => {
  const input = ['!$a = %json_add([0], 9)', '!$value = $a[1]', '!$sum = $value + 3',
    '!$difference = $value - 3', '!$negative = -$value', '!$less = $value < 10',
    '!$zero = %json_add([],0)', '!if $zero[0]', 'A -> B: excluded', '!endif',
    'A -> B: $value.units $sum $difference $negative $less %mod($value,8) %mod(%intval($value),8)'];
  assert.equal(expand(input.join('\n')), 'A -> B: 9.units 93 6 -9 1 0 1');
  const failure = preprocessText('!$a = %json_add([], 9)\nA -> B: %random($a[0])', { runtime: { seed: 9 } });
  assert.equal(failure.ok, false);
  assert.match(failure.diagnostics[0].hint, /%intval/);
});

test('an object append without a value and an unconverted scalar report physical errors', () => {
  for (const [statement, message, hint] of [
    ['%json_add($d,"lane")', /property name and value/, /%json_add\(object,key,value\)/],
    ['%json_remove("plain",1)', /requires JSON data/, /%str2json/],
  ]) {
    const result = preprocessText(source('A -> B: ' + statement), { sourceName: 'warehouse.ink' });
    assert.equal(result.ok, false);
    const issue = result.diagnostics[0];
    assert.deepEqual(issue.location, { file: 'warehouse.ink', line: 2, column: 9 });
    assert.match(issue.message, message);
    assert.match(issue.hint, hint);
  }
  let nested = 0;
  for (let depth = 0; depth < 40; depth++) nested = [nested];
  for (const [statement, value, message] of [
    ['%json_add([], $value)', nested, 'JSON nesting exceeds 40 levels.'],
    ['%json_add($value, $value[0])', ['x'.repeat(110_000)], 'JSON data exceeds 200000 characters.'],
  ]) {
    const result = preprocessText('A -> B: ' + statement, { sourceName: 'bounds.ink', variables: { $value: value } });
    assert.equal(result.ok, false);
    const issue = result.diagnostics[0];
    assert.equal(issue.code, 'text-unsupported');
    assert.equal(issue.message, message);
    assert.deepEqual(issue.location, { file: 'bounds.ink', line: 1, column: 9 });
  }
});

test('async module edits share data without modifying supplied nested variables', async () => {
  const variables = { $items: [{ id: 'north', bays: [1] }] };
  const result = await preprocessTextAsync('!include branch.ink\nA -> B: $updated $items', {
    variables,
    include: async () => ({ id: 'branch.ink', source: '!$updated = %json_add($items, $items[0])' }),
  });
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  assert.equal(result.value.source, 'A -> B: [{"id":"north","bays":[1]},{"id":"north","bays":[1]}] [{"id":"north","bays":[1]}]');
  assert.deepEqual(variables, { $items: [{ id: 'north', bays: [1] }] });
});

test('the runnable history compiles and draws the same messages in both renderers', async () => {
  const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
  const model = parseText(example);
  assert.deepEqual(JSON.parse(execFileSync(process.execPath, [cli, 'compile', '-'], { input: example })), model);
  assert.deepEqual(model.events.map(event => event.label), [
    'Draft has 2 entries and starts at Intake', 'History has 3 entries and ends at Approved', 'Reopen as Intake',
  ]);
  for (const renderer of ['inkstick', 'excalidraw']) {
    assert.equal(await renderSvg(example, { renderer }), await renderSvg(model, { renderer }));
  }
});
