import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { createRenderFingerprint,parseText,renderSvg,withRenderFingerprint } from '@inkstick/core';

const bin=fileURLToPath(new URL('../dist/mcp-cli.js',import.meta.url));
const diagram='!pragma layout vizjs\nclass Intake\nclass Dock\nIntake --> Dock : dispatch manifest';
async function withClient(args,work) {
  const env=Object.fromEntries(Object.entries(process.env).filter(([k,v])=>k!=='GRAPHVIZ_DOT'&&v!==undefined));
  const client=new Client({name:'trusted-dot-consumer',version:'1.0.0'});
  await client.connect(new StdioClientTransport({command:process.execPath,args:[bin,...args],env,stderr:'pipe'}));
  try { await work((name,input)=>client.callTool({name:'inkstick_'+name,arguments:input})); }
  finally { await client.close(); }
}

test('MCP keeps native executable selection in startup configuration',()=>withClient(
  ['--dot-path','/unavailable-graphviz/dot','--strict-graphviz'],async call=>{
    const discovered=(await call('notations',{})).structuredContent.layoutExecution;
    assert.equal(discovered.graphviz,'process');assert.ok(!JSON.stringify(discovered).includes('/unavailable'));
    const valid=await call('validate',{diagram});assert.equal(valid.structuredContent.ok,true);
    const error=await call('render',{diagram});assert.equal(error.isError,true);
    assert.equal(error.structuredContent.diagnostics[0].code,'graphviz-executable');
    assert.equal((await call('render',{diagram,graphviz:{executable:'/other'}})).isError,true);
  }));

test('live MCP uses the trusted native process and its passive freshness identity',{skip:!existsSync('/usr/bin/dot')},()=>withClient(
  ['-graphvizdot','/usr/bin/dot'],async call=>{
    const result=await call('render',{diagram,renderer:'excalidraw',format:'svg'});
    assert.ok(!result.isError,JSON.stringify(result.structuredContent));
    const svg=Buffer.from(result.content.find(row=>row.type==='resource').resource.blob,'base64').toString();
    assert.match(svg,/dispatch manifest/);assert.ok(!svg.includes('/usr/bin/dot'));
    const graphviz={executable:'/usr/bin/dot',fallback:'available'};
    const model=parseText(diagram);
    const stamped=withRenderFingerprint(await renderSvg(model,{graphviz,metadata:true}),createRenderFingerprint(model,{graphviz}));
    const checked=await call('check_freshness',{diagram,image:stamped,format:'svg'});
    assert.equal(checked.structuredContent.fresh,true);
  }));
