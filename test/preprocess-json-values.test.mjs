import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compileText, preprocessText } from '@inkstick/core';

const sourceName='parcel/data.ink';
const run=(source,options={})=>preprocessText(source,{sourceName,...options});

test('structured JSON lookup preserves arbitrary numeric spelling and attachment offsets', () => {
  const input='!$p = {"weight":0.00,"parts":[{"key":"access","id":90071992547409937}]}\nA -> B: $p.parts[0].key $p.parts[0].id $p.weight';
  const result=run(input);
  assert.equal(result.ok,true,JSON.stringify(result.diagnostics));
  assert.equal(result.value.source,'A -> B: access 90071992547409937 0.00');
  const spans=result.value.lines[0].origins.filter(span=>span.fixed);
  assert.equal(spans.length,3);
  assert.deepEqual(spans.map(span=>span.location.line),[2,2,2]);
});

test('multiline assignments preserve data row positions and produce ordered foreach messages', () => {
  const input=[
    '!$list = [','  {"name":"west","cost":1.20},','  {"name":"east","cost":1e+30}',']',
    '!foreach $entry in $list','Desk -> Locker: $entry.name $entry.cost','!endfor',
  ].join('\n');
  const result=compileText(input,{sourceName});
  assert.equal(result.ok,true,JSON.stringify(result.diagnostics));
  assert.deepEqual(result.input.events.map(event=>event.label),['west 1.20','east 1e+30']);
  assert.deepEqual(result.preprocessed.lines.map(line=>line.location.line),[6,6]);
});

test('JSON output retains object entry order and final duplicate lookup', () => {
  const input='!$item = {"2":2,"1":1,"mode":"first","mode":"second","__proto__":"own"}\nA -> B: $item\nA -> B: $item.mode $item.__proto__ <$item.absent>';
  const result=run(input);
  assert.equal(result.value.source,
    'A -> B: {"2":2,"1":1,"mode":"first","mode":"second","__proto__":"own"}\nA -> B: second own <>');
});

test('str2json parses passive strings in assignments and inline references', () => {
  const input='!$rows = %str2json(\'[{"code":"B"}]\')\nA -> B: $rows[0].code %str2json(\'{"qty":3.000}\').qty';
  const result=run(input);
  assert.equal(result.ok,true,JSON.stringify(result.diagnostics));
  assert.equal(result.value.source,'A -> B: B 3.000');
});

test('foreach requires an array, and source brace failures identify the physical opening or mismatched closer', () => {
  const loop=run('!foreach $entry in {"label":"x"}\nA -> B\n!endfor');
  assert.equal(loop.ok,false);
  assert.match(loop.diagnostics[0].message,/requires a JSON array/);
  const bad=run('!$payload = [\n {"label":"x"]\n]');
  assert.equal(bad.ok,false);
  assert.equal(bad.diagnostics[0].message,'Mismatched JSON delimiter.');
  assert.equal(bad.diagnostics[0].location.line,2);
  const missing=run('!$payload = {\n "label": "x"');
  assert.equal(missing.diagnostics[0].message,'Unclosed multiline JSON data.');
  assert.equal(missing.diagnostics[0].location.line,1);
});

test('passive caller arrays can seed iteration without mutating the input object', () => {
  const variables={$entries:[{name:'Parcel'},{name:'Ticket'}]};
  const result=run('!foreach $entry in $entries\nclass $entry.name\n!endfor',{variables});
  assert.equal(result.value.source,'class Parcel\nclass Ticket');
  assert.deepEqual(variables,{$entries:[{name:'Parcel'},{name:'Ticket'}]});
});
