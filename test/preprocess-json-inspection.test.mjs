import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { compileText, parseText, preprocessingCapabilities, preprocessText, renderSvg } from '@inkstick/core';

const example = await readFile(new URL('../examples/preprocess-json-inspection.ink', import.meta.url), 'utf8');
const data = '!$data = {"9":"north","2":"south","stage":"old","stage":"new","__proto__":null}';
const source = (...rows) => [data, ...rows].join('\n');

function expand(input, options) {
  const result = preprocessText(input, options);
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  return result.value.source;
}

test('object size and key enumeration include repeated names in authored order', () => {
  assert.equal(expand(source('A -> B: %size($data) %get_json_keys($data) $data.stage')),
    'A -> B: 5 ["9","2","stage","stage","__proto__"] new');
  assert.equal(expand('A -> B: %get_json_keys(["a", "b"]) %get_json_keys({})'), 'A -> B: [] []');
});

test('typed data uses scalar type names independent of its displayed spelling', () => {
  const input = source('!$items = ["a", 1.20, true, null]',
    'A -> B: %get_json_type($data) %get_json_type($items) %get_json_type($items[0]) %get_json_type($items[1])',
    'B --> A: %get_json_type($items[2]) %get_json_type($items[3]) %get_json_type(false) %get_json_type(%false())');
  assert.equal(expand(input), 'A -> B: object array string number\nB --> A: boolean json string number');
});

test('size distinguishes ordinary member strings and integers from explicit JSON scalars', () => {
  const input = source(`!$text = %str2json('"x😀"')`, '!$items = ["x😀", 31, true, null]',
    'A -> B: %size($text) %size(%string($text)) %size($items[0]) %size($items)',
    'B --> A: %size($items[1]) %size($items[2]) %size($items[3]) %size(1)');
  assert.equal(expand(input), 'A -> B: 0 3 3 4\nB --> A: 0 0 0 0');
});

test('iteration retains JSON string provenance and indexed lookup exposes plain text', () => {
  const input = source('!$keys = %get_json_keys($data)', '!foreach $key in $keys',
    'A -> B: %size($key) %get_json_type($key) <$key> <$data[$key]>', '!endfor',
    'B --> A: %size($keys[0])');
  assert.equal(expand(input), [
    'A -> B: 0 string <9> <north>', 'A -> B: 0 string <2> <south>',
    'A -> B: 0 string <stage> <new>', 'A -> B: 0 string <stage> <new>',
    'A -> B: 0 string <__proto__> <null>', 'B --> A: 1',
  ].join('\n'));
});

test('only own string keys can match and a null value still has a key', () => {
  const input = source(`!$key = %str2json('"stage"')`,
    'A -> B: %json_key_exists($data,$key) %json_key_exists($data,"__proto__") %json_key_exists($data,"toString")',
    'B --> A: %json_key_exists($data,9) %json_key_exists($data,"9") %json_key_exists([1],"0") %json_key_exists($data,%true())');
  assert.equal(expand(input), 'A -> B: 1 1 0\nB --> A: 0 1 0 0');
});

test('string provenance preserves expansion, arithmetic comparison, empty truth and SDK variables', () => {
  const variables = { $word: 'parcel', $list: ['parcel', { count: 31 }] };
  const input = source(`!$number = %str2json('"42"')`, `!$empty = %str2json('""')`,
    '!$matches = $number == 42', '!if $empty', 'A -> B: hidden', '!endif',
    'A -> B: $number.units $matches %size($word) %size($list[0]) $list[1].count');
  assert.equal(expand(input, { variables }), 'A -> B: 42.units 1 6 6 31');
  assert.deepEqual(variables, { $word: 'parcel', $list: ['parcel', { count: 31 }] });
});

test('an invalid key-list operand reports the actual nested call location', () => {
  const result = compileText('A -> B: %string(%get_json_keys(5))', { sourceName: 'manifest.ink' });
  assert.equal(result.ok, false);
  const issue = result.diagnostics[0];
  assert.equal(issue.code, 'text-syntax');
  assert.equal(issue.message, 'Expected a JSON object.');
  assert.deepEqual(issue.location, { file: 'manifest.ink', line: 1, column: 17 });
  assert.match(issue.hint, /documented preprocessing expressions/);
});

test('the SDK advertises all four builtins and rejects an invalid argument count', () => {
  const names = ['%size', '%get_json_type', '%get_json_keys', '%json_key_exists'];
  for (const name of names) assert.ok(preprocessingCapabilities.builtins.includes(name));
  const result = preprocessText('A -> B: %json_key_exists({})');
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].message, 'Invalid argument count for %json_key_exists.');
});

test('the runnable manifest compiles through CLI and renders from the same canonical model', async () => {
  const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
  const model = parseText(example);
  const compiled = execFileSync(process.execPath, [cli, 'compile', '-'], { input: example });
  assert.deepEqual(JSON.parse(compiled), model);
  assert.deepEqual(model.events.map(event => event.label), [
    'Inspect 4 manifest entries', 'Entry 9 = north', 'Entry 2 = south',
    'Entry lane = dispatch', 'Entry lane = dispatch', 'Confirm dispatch as string',
  ]);
  for (const renderer of ['inkstick', 'excalidraw']) {
    assert.equal(await renderSvg(example, { renderer }), await renderSvg(model, { renderer }));
  }
});
