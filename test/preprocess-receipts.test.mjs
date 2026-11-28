import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compileText, createMemoryIncludeResolver, preprocessText } from '@inkstick/core';

const sourceName='parcel/receipt.ink';
const run=(text,other={})=>preprocessText(text,{sourceName,...other});

test('a passing assertion leaves source unchanged and its detail remains unevaluated',()=>{
  const result=run('!$parcel = "west:2"\n!assert $parcel == "west:2" : 1 / 0\nDesk -> Locker: $parcel');
  assert.equal(result.ok,true,JSON.stringify(result.diagnostics));
  assert.equal(result.value.source,'Desk -> Locker: west:2');
});

test('assertions preserve earlier logs and report a custom message and original source location',()=>{
  const result=run('!$count=1\n!log First\nDesk -> Locker: Prior\n  !assert $count > 2 : "Only " + $count\nDesk -> Locker: Later');
  assert.equal(result.ok,false);
  assert.equal(result.partial.source,'Desk -> Locker: Prior');
  assert.equal(result.logs[0].text,'First');
  assert.equal(result.diagnostics[0].message,'Only 1');
  assert.deepEqual(result.diagnostics[0].location,{line:4,column:3,file:sourceName});
  assert.match(run('!assert 0').diagnostics[0].message,/assertion failed/);
});

test('memory receipts sort variable names and keep exact JSON spelling',()=>{
  const result=run('!$z = {"n":1e30}\n!$a = "parcel"\n!dump_memory snapshot\n!undef $a\n!dump_memory\nDesk -> Locker: Check');
  assert.deepEqual(result.value.logs.map(row=>[row.kind,row.text]),[
    ['memory-dump','memory dump snapshot\nglobal $a = parcel\nglobal $z = {"n":1e30}'],
    ['memory-dump','memory dump\nglobal $z = {"n":1e30}'],
  ]);
});

test('log and memory receipts are bounded independently of generated source',()=>{
  const result=run('!log Thirty bytes would exceed this limit',{limits:{outputCharacters:8}});
  assert.equal(result.ok,false);
  assert.equal(result.diagnostics[0].code,'text-unsupported');
  assert.equal(result.partial.source,'');
  const memory=run('!$a = "parcel"\n!dump_memory',{limits:{outputCharacters:16}});
  assert.equal(memory.ok,false);
  assert.match(memory.diagnostics[0].message,/logs exceed/);
});

test('Boolean conversion and dynamic variable reads preserve the current scope',()=>{
  const result=run('!$x="yes"\n!$which="$x"\nA -> B: %boolval("TRUE") %boolval("0") %get_variable_value($which) <%get_variable_value("absent")>');
  assert.equal(result.value.source,'A -> B: 1 0 yes <>');
  const bad=run('!$x = %boolval("yes")');
  assert.equal(bad.ok,false);
  assert.match(bad.diagnostics[0].hint,/Use true, false, zero or one/);
  assert.match(run('!LOG a').diagnostics[0].message,/requires lowercase/);
});

test('included assertion diagnostics retain caller and physical module coordinates',()=>{
  const include=createMemoryIncludeResolver({'parcel/guard.ink':'!assert %false() : "Include guard"'});
  const result=compileText('!include guard.ink',{sourceName,include});
  const error=result.diagnostics[0];
  assert.equal(result.ok,false);
  assert.equal(error.message,'Include guard');
  assert.equal(error.location.file,'parcel/guard.ink');
  assert.equal(error.expansionTrace[0].file,sourceName);
});
