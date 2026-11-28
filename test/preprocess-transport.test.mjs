import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test, before, after } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { compileDocumentSet, extractDiagramMetadata, parseText, validate } from '@inkstick/core';

const cli=fileURLToPath(new URL('../dist/cli.js',import.meta.url));
const mcp=fileURLToPath(new URL('../dist/mcp-cli.js',import.meta.url));
const run=(args,input)=>spawnSync(process.execPath,[cli,...args],{input,encoding:'utf8',maxBuffer:3_000_000});
const client=new Client({name:'passive-initial-data',version:'1.0.0'});
const call=(name,args)=>client.callTool({name:'inkstick_'+name,arguments:args});
const source='!$name ?= "fallback"\n!log Using $name\n!dump_memory\nDesk -> Locker: $name';

before(()=>client.connect(new StdioClientTransport({command:process.execPath,args:[mcp],stderr:'pipe'})));
after(()=>client.close());

test('CLI initial strings and ordered messages stay separate from compiled JSON',()=>{
  const compiled=run(['compile','-','-D$name=Pickup'],source);
  assert.equal(compiled.status,0,compiled.stderr);
  assert.equal(JSON.parse(compiled.stdout).events[0].label,'Pickup');
  assert.match(compiled.stderr,/preprocess: 2: Using Pickup/);
  assert.doesNotMatch(compiled.stderr,/memory dump/);
  const data=run(['preprocess','-','--json','--verbose','--define','$name=Pickup'],source);
  assert.equal(data.status,0,data.stderr);
  assert.equal(JSON.parse(data.stdout).source,'Desk -> Locker: Pickup');
  assert.deepEqual(JSON.parse(data.stdout).logs.map(row=>row.kind??'regular'),['regular','memory-dump']);
  assert.match(data.stderr,/preprocess: <input>:3: memory dump/);
});

test('CLI and SDK preserve earlier receipts in failed assertions',()=>{
  const diagram='!log Received\n!assert 0 : "Missing value"\nDesk -> Locker: never';
  const result=run(['compile','-'],diagram);
  assert.equal(result.status,1);
  assert.equal(result.stdout,'');
  assert.match(result.stderr,/preprocess: 1: Received[\s\S]*Missing value/);
  assert.equal(validate(diagram).logs[0].text,'Received');
  assert.throws(()=>parseText(diagram),error=>error.logs[0].text==='Received' && error.diagnostics[0].message==='Missing value');
});

test('SDK packet compilation retains log order across independent envelope scopes',()=>{
  const packet='@startuml\n!log First\nclass Ticket\n@enduml\n@startuml\n!log Second\nclass Locker\n@enduml';
  const compiled=compileDocumentSet(packet);
  assert.equal(compiled.ok,true);
  assert.deepEqual(compiled.logs.map(row=>[row.text,row.location.line]),[['First',2],['Second',6]]);
});

test('MCP validates and renders supplied JSON variables and separates log blocks from the image',async()=>{
  const diagram='!log Ready $item.code\nDesk -> Locker: $item.code';
  const preprocess={sourceName:'bundle/root.ink',variables:{$item:{code:'Parcel'}}};
  const inspected=await call('validate',{diagram,preprocess});
  assert.equal(inspected.structuredContent.ok,true);
  assert.equal(inspected.structuredContent.logs[0].text,'Ready Parcel');
  const output=await call('render',{diagram,preprocess,format:'svg',metadata:true});
  assert.equal(output.isError,undefined);
  assert.deepEqual(JSON.parse(output.content[0].text).logs,output.structuredContent.logs);
  const resource=output.content.find(item=>item.type==='resource');
  const image=Buffer.from(resource.resource.blob,'base64');
  assert.equal(extractDiagramMetadata(image).model.events[0].label,'Parcel');
});

test('MCP refusals and selected packet outputs retain ordered logs',async()=>{
  const fail=await call('render',{diagram:'!log Pending\n!assert %false() : "Stop"',format:'svg'});
  assert.equal(fail.isError,true);
  assert.equal(fail.structuredContent.logs[0].text,'Pending');
  assert.equal(fail.structuredContent.diagnostics[0].message,'Stop');
  const packet='@startuml(id=a)\n!log First\nclass Ticket\n@enduml\n@startuml(id=b)\n!log Second\nclass Locker\n@enduml';
  const selection=await call('render',{diagram:packet,document:'b',format:'svg'});
  assert.equal(selection.isError,undefined);
  assert.deepEqual(selection.structuredContent.logs.map(row=>row.text),['First','Second']);
  assert.equal(selection.structuredContent.outputs[0].sourceDocument.sourceId,'b');
});
