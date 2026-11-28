import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compileText, createMemoryIncludeResolver, parseText, preprocessText } from '@inkstick/core';

const options = { sourceName: 'intake.ink' };
const check = input => preprocessText(input, options);

test('scalar substitutions retain fixed origins and subsequent physical columns', () => {
  const result = check('!$who = "Locker"\nDesk -> $who: request');
  assert.equal(result.value.source, 'Desk -> Locker: request');
  assert.deepEqual(result.value.lines[0].origins.map(o => [o.offset,o.length,o.location.column,o.fixed]), [
    [0,8,1,undefined],[8,6,9,true],[14,9,13,undefined],
  ]);
  const compiled = compileText('!$who = "Locker"\nDesk -> $who: request', options);
  assert.equal(compiled.ok,true);
  assert.equal(compiled.input.events[0].to,'Locker');
});

test('signed arithmetic follows precedence, comparison, truncation and overflow diagnostics', () => {
  const result = check('!$x = 2 + 3 * 4\n!$y = -9 / 2\n!$z = (8 > 3) && 1\nA -> B: $x $y $z');
  assert.equal(result.value.source,'A -> B: 14 -4 1');
  assert.equal(check('!$x = -2147483648\nA -> B: $x').value.source,'A -> B: -2147483648');
  for (const [expression, message] of [['2147483648', /signed 32-bit/], ['1 / 0', /Division by zero/]]) {
    const bad = check('!$x = ' + expression);
    assert.equal(bad.ok,false);
    assert.match(bad.diagnostics[0].message,message);
    assert.equal(bad.diagnostics[0].location.line,1);
  }
});

test('defaults do not evaluate their expression again and scopes accept passive initial data', () => {
  const result = preprocessText('!$initial ?= 1/0\n!$local ?= 8\nA -> B: $initial $local $unset', {
    variables: {$initial:'first'},
  });
  assert.equal(result.value.source,'A -> B: first 8 $unset');
  assert.equal(check('!$x = 1 / 0 @').diagnostics[0].message,'Unexpected expression token.');
  const bad = preprocessText('A -> B', {variables:{'bad-name':true}});
  assert.equal(bad.ok,false);
  assert.match(bad.diagnostics[0].message,/Invalid initial variable name/);
});

test('raw constant definitions, undefinition and variable/text join retain label data', () => {
  const result = check('!define REQUEST scan\n!$phase = "ready"\nA -> B: REQUEST $REQUEST $phase##Now\n!undef REQUEST\nA -> B: REQUEST');
  assert.equal(result.value.source,'A -> B: scan $scan readyNow\nA -> B: REQUEST');
  assert.equal(check('!$note = "new\\n" + "ready"\nA -> B: $note').value.source,'A -> B: new\\nready');
  assert.equal(check('!define ACTION scan(ticket)\nA -> B: ACTION').value.source,'A -> B: scan(ticket)');
});

test('include names can be expanded and modules update the current scalar scope', () => {
  const include = createMemoryIncludeResolver({ 'local.ink': '!$count = $count + 1\nclass $id'});
  const input = '!$module = "local.ink"\n!$count = 0\n!$id = "Ticket"\n!include $module\nclass Locker\nLocker -- Ticket : $count';
  const expanded = preprocessText(input,{include});
  assert.equal(expanded.value.source,'class Ticket\nclass Locker\nLocker -- Ticket : 1');
  assert.deepEqual(parseText(input,{include}).nodes.map(row=>row.id),['Ticket','Locker']);
});

test('logs are ordered passive side effects with physical positions', () => {
  const result = check('!global $phase = "start"\n  !log Phase $phase\n!local $phase = "done"\n  !log Phase $phase\nA -> B: $phase');
  assert.equal(result.value.source,'A -> B: done');
  assert.deepEqual(result.value.logs.map(log=>[log.text,log.location.line,log.location.column]), [
    ['Phase start',2,3],['Phase done',4,3],
  ]);
});
