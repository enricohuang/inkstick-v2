import assert from 'node:assert/strict';
import { before, after, test } from 'node:test';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { createMemoryIncludeResolver, createRenderFingerprint, parseText, renderSvg, withRenderFingerprint } from '@inkstick/core';

const entry=fileURLToPath(new URL('../dist/mcp-cli.js',import.meta.url));
const cli=fileURLToPath(new URL('../dist/cli.js',import.meta.url));
const client=new Client({name:'freshness-control',version:'1.0.0'});
const call=(name,args)=>client.callTool({name:'inkstick_'+name,arguments:args});
const check=args=>call('check_freshness',args);
const source='Desk -> Locker: Request\nLocker --> Desk: Ready';
const fresh={ok:true,fresh:true,reason:'fresh',sourceMatches:true};
const executable=(input,options=[])=>execFileSync(process.execPath,[cli,'render','-','--skip-fresh',...options],{
  input,stdio:['pipe','pipe','pipe'],maxBuffer:3_000_000,
});

before(()=>client.connect(new StdioClientTransport({command:process.execPath,args:[entry],stderr:'pipe'})));
after(()=>client.close());

test('MCP compares CLI SVG receipts and advertises its passive image size bound',async()=>{
  const image=executable(source).toString();
  const reply=await check({diagram:source,image,format:'svg'});
  assert.deepEqual(reply.structuredContent,fresh);
  const tool=(await call('notations',{})).structuredContent.sourceFreshness;
  assert.equal(tool.tool,'inkstick_check_freshness');
  assert.equal(tool.maxImageBytes,16_000_000);
  const changed=await check({diagram:source+'\n\' Record note',image,format:'svg'});
  assert.equal(changed.structuredContent.reason,'source-changed');
});

test('a selected physical PNG agrees with CLI stamping and rejects an alternate selection',async()=>{
  const diagram='page 2x2\nclass Ticket\nclass Locker\nTicket -- Locker';
  const image=executable(diagram,['--format','png','--page','3','--scale','1.5']).toString('base64');
  const input={diagram,image,format:'png',page:3,scale:1.5};
  assert.deepEqual((await check(input)).structuredContent,fresh);
  assert.equal((await check({...input,page:2})).structuredContent.reason,'render-options-changed');
  assert.equal((await check({...input,scale:2})).structuredContent.reason,'render-options-changed');
});

test('a named document receipt does not change when an unselected sibling changes',async()=>{
  const packet='@startuml(id=first)\nclass Ticket\n@enduml\n@startuml(id=second)\nclass Locker\n@enduml';
  const image=executable(packet,['--document','first','--page','1']).toString();
  const reply=await check({diagram:packet.replace('class Locker','class Record'),image,format:'svg',document:'first',page:1});
  assert.deepEqual(reply.structuredContent,fresh);
  const ambiguous=await check({diagram:packet,image,format:'svg'});
  assert.equal(ambiguous.isError,true);
  assert.equal(ambiguous.structuredContent.diagnostics[0].code,'freshness-selection');
});

test('current supplied module text determines the expected comparison fingerprint',async()=>{
  const diagram='!include locker.ink\nclass Ticket';
  const module={'locker.ink':'class Locker'};
  const model=parseText(diagram,{include:createMemoryIncludeResolver(module)});
  const image=withRenderFingerprint(await renderSvg(model,{metadata:true}),createRenderFingerprint(model));
  const settings={diagram,image,format:'svg',preprocess:{modules:module}};
  assert.deepEqual((await check(settings)).structuredContent,fresh);
  const changed=await check({...settings,preprocess:{modules:{'locker.ink':'class Changed'}}});
  assert.equal(changed.structuredContent.reason,'model-changed');
});

test('MCP distinguishes malformed transport bytes, corrupt metadata and unstamped images',async()=>{
  const carrier=await check({diagram:source,format:'png',image:'data:image/png;base64,AAAA'});
  assert.equal(carrier.isError,true);
  assert.equal(carrier.structuredContent.diagnostics[0].code,'metadata-malformed');
  const corrupt=await check({diagram:source,format:'png',image:Buffer.from('damaged').toString('base64')});
  assert.equal(corrupt.structuredContent.reason,'metadata-invalid');
  const bare=await check({diagram:source,format:'svg',image:await renderSvg(source)});
  assert.equal(bare.structuredContent.reason,'metadata-missing');
  const legacy=await check({diagram:source,format:'svg',image:await renderSvg(source,{metadata:true})});
  assert.equal(legacy.structuredContent.reason,'render-unverified');
});

test('the live planner rejects ambiguity before rendering a large grid',async()=>{
  const diagram='page 10000x10000\nclass Locker';
  const result=await check({diagram,format:'png',image:Buffer.from('damaged').toString('base64')});
  assert.equal(result.isError,true);
  assert.equal(result.structuredContent.diagnostics[0].code,'freshness-selection');
});
