import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { parseText, preprocessText, renderSvg } from '@inkstick/core';

const example = await readFile(new URL('../examples/preprocess-json-patch.ink', import.meta.url), 'utf8');
const fixture = [
  '!$draft = {"tag":"old","tag":"current","config":{"lane":"east","lane":"west","shift":"day"},"keep":1}',
  '!$patch = {"config":{"lane":"north","badge":"ops"},"2":6,"3":8,"2":7}',
  '!$items = ["west",{"name":"gate"},3.00]',
];

function expanded(...rows) {
  const result = preprocessText([...fixture, ...rows].join('\n'));
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  return result.value.source;
}

test('setting an object entry keeps the earlier duplicate and appends a missing field', () => {
  assert.equal(expanded('!$next = %json_set($draft,"tag","ready")',
    '!$next = %json_set($next,1,"first")',
    'A -> B: $draft.tag $next.tag %get_json_keys($next) $next[1]',
    'B --> A: %json_remove($next,"tag").tag'),
  'A -> B: current ready ["tag","tag","config","keep","1"] first\nB --> A: old');
});

test('patching descends only into matching objects and updates the latest occurrence', () => {
  assert.equal(expanded('!$old = $draft.config', '!$next = %json_set($draft,$patch)',
    'A -> B: $next.config $old $patch.config %get_json_keys($next)',
    'B --> A: $next[2] $next[3] $next.keep'),
  'A -> B: {"lane":"east","lane":"north","shift":"day","badge":"ops"} ' +
    '{"lane":"east","lane":"west","shift":"day"} {"lane":"north","badge":"ops"} ' +
    '["tag","tag","config","keep","2","3"]\nB --> A: 7 8 1');
});

test('repeated patch fields are applied in order across scalar and object changes', () => {
  assert.equal(expanded('!$change = {"config":{"extra":3},"config":"reset","config":{"last":4},"config":{"more":5}}',
    '!$next = %json_set($draft,$change)', 'A -> B: $next.config $change.config'),
  'A -> B: {"last":4,"more":5} {"more":5}');
});

test('an array set requires an in-range source integer and keeps the original', () => {
  assert.equal(expanded('!$index = %str2json("1")', 'A -> B: %json_set($items,1,"updated") $items',
    'B --> A: %json_set($items,$index,2) %json_set($items,"1",2) %json_set($items,-1,2) %json_set($items,3,2)'),
  'A -> B: ["west","updated",3.00] ["west",{"name":"gate"},3.00]\n' +
    'B --> A: ["west",{"name":"gate"},3.00] ["west",{"name":"gate"},3.00] ' +
    '["west",{"name":"gate"},3.00] ["west",{"name":"gate"},3.00]');
});

test('two-argument set leaves unlike values alone and typed scalar set preserves its value', () => {
  assert.equal(expanded('!$value = %str2json("4.30")', '!$first = %json_set($draft,0)',
    'A -> B: $first.tag %json_set($items,0) %json_set($value,$patch) %json_set($value,0,1)'),
  'A -> B: current ["west",{"name":"gate"},3.00] 4.30 4.30');
});

test('merging replaces whole object fields and concatenates arrays in source order', () => {
  assert.equal(expanded('!$next = %json_merge($draft,$patch)',
    'A -> B: $next.config $draft.config %get_json_keys($next) $next[2]',
    'B --> A: %json_merge($items,[null,31])'),
  'A -> B: {"lane":"north","badge":"ops"} {"lane":"east","lane":"west","shift":"day"} ' +
    '["tag","tag","config","keep","2","3"] 7\nB --> A: ["west",{"name":"gate"},3.00,null,31]');
});

test('unlike containers and paired scalars retain the first operand', () => {
  assert.equal(expanded('!$number = %str2json("1.200")', '!$none = %str2json("null")',
    'A -> B: %json_merge($draft,$items).tag %json_merge($items,$draft)[0] %json_merge($number,$none)'),
  'A -> B: current west 1.200');
});

test('invalid merge operands report the original instruction with corrective data hints', () => {
  for (const [expression, message, hint] of [
    ['%json_merge({}, %str2json("null"))', /container with a scalar/, /Merge two objects or two arrays/],
    ['%json_merge(%str2json("null"), [])', /container with a scalar/, /Merge two objects or two arrays/],
    ['%json_merge([], "yellow")', /requires JSON data/, /%str2json/],
    ['%json_set(5, {})', /requires JSON data/, /%str2json/],
  ]) {
    const result = preprocessText('A -> B: ' + expression, { sourceName: 'changes.ink' });
    assert.equal(result.ok, false);
    const issue = result.diagnostics[0];
    assert.equal(issue.code, 'text-syntax');
    assert.deepEqual(issue.location, { file: 'changes.ink', line: 1, column: 9 });
    assert.match(issue.message, message);
    assert.match(issue.hint, hint);
  }
});

test('the runnable patch and merge render identical source and canonical messages', async () => {
  const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
  const model = parseText(example);
  assert.deepEqual(JSON.parse(execFileSync(process.execPath, [cli, 'compile', '-'], { input: example })), model);
  assert.deepEqual(model.events.map(event => event.label), [
    'Draft uses West at Morning', 'Patch keeps West and changes to Evening', 'Merge keeps 1 field in dock',
  ]);
  for (const renderer of ['inkstick', 'excalidraw']) {
    assert.equal(await renderSvg(example, { renderer }), await renderSvg(model, { renderer }));
  }
});
