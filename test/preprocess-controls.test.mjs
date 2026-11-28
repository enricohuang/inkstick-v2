import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compileText, createMemoryIncludeResolver, preprocessText } from '@inkstick/core';

const sourceName='parcel/dispatch.ink';
const run=(source,more={})=>preprocessText(source,{sourceName,...more});

test('conditional branches evaluate in order and only the selected branch emits source', () => {
  const input=[
    '!$count = 2','!if %false()','!include unevaluated.ink','!elseif ($count == 2) && %not(%false())',
    'Desk -> Locker: selected','!else','Desk -> Locker: ignored','!endif',
  ].join('\n');
  const result=run(input);
  assert.equal(result.ok,true,JSON.stringify(result.diagnostics));
  assert.equal(result.value.source,'Desk -> Locker: selected');
  assert.equal(result.value.lines[0].location.line,5);
});

test('defined names work inside nested scopes and initial variables are passive', () => {
  const input=[
    '!ifdef $label','!if %variable_exists("$label")','Desk -> Locker: $label','!endif','!endif',
    '!ifndef Missing','Desk -> Locker: absent','!endif',
  ].join('\n');
  const result=run(input,{variables:{$label:'supplied'}});
  assert.equal(result.value.source,'Desk -> Locker: supplied\nDesk -> Locker: absent');
});

test('bounded while loops emit in order with stable physical positions', () => {
  const input=[
    '!$slot = 1','!while $slot <= 3','Desk -> Locker: Slot $slot','!$slot = $slot + 1','!endwhile',
  ].join('\n');
  const result=compileText(input,{sourceName});
  assert.equal(result.ok,true,JSON.stringify(result.diagnostics));
  assert.deepEqual(result.input.events.map(row=>row.label),['Slot 1','Slot 2','Slot 3']);
  assert.deepEqual(result.preprocessed.lines.map(row=>row.location.line),[3,3,3]);
  assert.deepEqual(result.preprocessed.lines.map(row=>row.origins.at(-1).location.column),[22,22,22]);
});

test('nested loops share budgets and preserve ordered emitted prefix on exhaustion', () => {
  const source='!while %true()\nDesk -> Locker: repeat\n!endwhile';
  const result=run(source,{limits:{steps:12}});
  assert.equal(result.ok,false);
  assert.equal(result.diagnostics[0].code,'text-unsupported');
  assert.match(result.diagnostics[0].message,/instruction budget/);
  assert.ok(result.partial.source.includes('repeat'));
});

test('block syntax failures preserve earlier completed statements and locate the opener', () => {
  const source='Desk -> Locker: guard\n!log Before\n!if 1\nDesk -> Locker: ignored';
  const result=run(source);
  assert.equal(result.ok,false);
  assert.equal(result.partial.source,'Desk -> Locker: guard');
  assert.deepEqual(result.logs.map(row=>row.text),['Before']);
  assert.equal(result.diagnostics[0].location.line,3);
  assert.match(result.diagnostics[0].message,/expected !endif/);
  assert.match(run('!else').diagnostics[0].message,/Unexpected !else/);
});

test('wrapped EOF implicit-close warnings and included conditional source trace remain visible', () => {
  const wrapped=run('@startuml\n!if %true()\nDesk -> Locker: visible\n@enduml\n');
  assert.equal(wrapped.ok,true);
  assert.match(wrapped.value.source,/visible/);
  assert.equal(wrapped.value.diagnostics[0].code,'text-if-end');
  const include=createMemoryIncludeResolver({'parcel/gate.ink':'!if 1\nDesk -> Locker: included\n!endif'});
  const included=run('!include gate.ink',{include});
  assert.equal(included.value.lines[0].location.file,'parcel/gate.ink');
  assert.equal(included.value.lines[0].location.line,2);
  assert.deepEqual(included.value.lines[0].trace,[{line:1,column:1,file:sourceName}]);
});
