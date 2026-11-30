import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { after,before,test } from 'node:test';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { diagram } from '@inkstick/core';

const client=new Client({name:'trace-resource-reader',version:'1.0.0'});
const entry=fileURLToPath(new URL('../dist/mcp-cli.js',import.meta.url));
const request=(diagram,options={})=>client.callTool({name:'inkstick_render',arguments:{diagram,format:'svg',...options}});
const graph=diagram('class',{exportOptions:{pages:{columns:2,rows:1}}}).traceLayout()
  .class('Depot').class('Dock').associate('Depot','Dock',{label:'prepare manifest'}).build();
before(()=>client.connect(new StdioClientTransport({command:process.execPath,args:[entry],stderr:'pipe'})));
after(()=>client.close());
function check(reply){
  assert.ok(!reply.isError,JSON.stringify(reply.structuredContent));
  const [trace]=reply.structuredContent.layoutTraces;
  const seen=reply.content.filter(row=>row.type==='resource'&&row.resource.uri.startsWith(trace.baseUri));
  assert.equal(seen.length,trace.artifacts.length);
  for(const resource of seen){
    const ref=trace.artifacts.find(row=>trace.baseUri+row.fileName===resource.resource.uri);
    const {text,mimeType}=resource.resource;
    assert.equal(mimeType,ref.mimeType);assert.equal(Buffer.byteLength(text),ref.bytes);
    assert.equal(createHash('sha256').update(text).digest('hex'),ref.sha256);
  }
  return trace;
}

test('live MCP returns a manifest and actual provider artifacts',async()=>{
  const result=await request('!pragma layout vizjs\n!pragma svek_trace on\nclass Depot\nclass Dock\nDepot --> Dock');
  const trace=check(result);
  assert.equal(result.structuredContent.layoutTrace,trace.baseUri);
  assert.ok(trace.artifacts.some(row=>row.mimeType==='text/vnd.graphviz'));
});

test('a grid reuses one whole-view receipt and disabled traces omit resources',async()=>{
  const result=await request(graph,{pages:'all'});
  const trace=check(result);
  assert.equal(result.structuredContent.layoutTraces.length,1);
  assert.equal(result.structuredContent.outputs.length,2);
  assert.ok(result.structuredContent.outputs.every(row=>row.layoutTrace===trace.baseUri));
  const disabled=await request({...graph,exportOptions:{layoutTrace:false}});
  assert.equal(disabled.structuredContent.layoutTraces,undefined);
});
