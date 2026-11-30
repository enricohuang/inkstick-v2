import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';

const bin=fileURLToPath(new URL('../dist/mcp-cli.js',import.meta.url));
const cli=fileURLToPath(new URL('../dist/cli.js',import.meta.url));
const diagram=await readFile(new URL('../examples/smetana-source.ink',import.meta.url),'utf8');
const jar=process.env.INKSTICK_TEST_SMETANA_JAR;
async function clientTest(args,body) {
  const client=new Client({name:'measured-runtime-consumer',version:'1.0.0'});
  const env=Object.fromEntries(Object.entries(process.env).filter(([key,value])=>key!=='INKSTICK_SMETANA_JAR'&&value!==undefined));
  await client.connect(new StdioClientTransport({command:process.execPath,args:[bin,...args],env,stderr:'pipe'}));
  try { await body((name,params)=>client.callTool({name:'inkstick_'+name,arguments:params})); }
  finally { await client.close(); }
}

test('MCP validation accepts the selection without granting a per-call runtime path',()=>clientTest([],async call=>{
  const valid=await call('validate',{diagram});
  assert.equal(valid.structuredContent.ok,true);
  const rejected=await call('render',{diagram,smetana:{jar:'/example.jar'}});
  assert.equal(rejected.isError,true);
  const missing=await call('render',{diagram});
  assert.equal(missing.isError,true);
  assert.equal(missing.structuredContent.diagnostics[0].code,'smetana-runtime');
}));

test('trusted startup options feed rendered resources and CLI freshness',{skip:!jar},()=>clientTest(['--smetana-jar',jar],async call=>{
  const reply=await call('render',{diagram,format:'svg',renderer:'excalidraw',metadata:true});
  assert.ok(!reply.isError,JSON.stringify(reply.structuredContent));
  assert.equal(reply.structuredContent.model.layoutOptions.engine,'smetana');
  const svg=Buffer.from(reply.content.find(content=>content.type==='resource').resource.blob,'base64').toString();
  assert.match(svg,/handoff manifest/);assert.ok(!svg.includes(jar));
  const stamped=execFileSync(process.execPath,[cli,'render','-','--skip-fresh','--smetana-jar',jar],
    {input:diagram,encoding:'utf8',maxBuffer:3_000_000});
  const freshness=await call('check_freshness',{diagram,image:stamped,format:'svg'});
  assert.equal(freshness.structuredContent.fresh,true);
}));
