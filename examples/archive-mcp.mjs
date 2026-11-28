import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';

const bytes = await readFile(new URL('./archive-library/dispatch.zip', import.meta.url));
const diagram = '!import dispatch.zip\n!include dispatch/route.ink';
const preprocess = { archives: { 'dispatch.zip': bytes.toString('base64') } };
const transport = new StdioClientTransport({
  command: process.execPath,
  args: [fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url))],
});
const client = new Client({ name: 'archive-library-example', version: '1.0.0' });
await client.connect(transport);
try {
  const result = await client.callTool({
    name: 'inkstick_validate',
    arguments: { diagram, preprocess },
  });
  if (!result.structuredContent?.ok) throw new Error(JSON.stringify(result.structuredContent));
  console.log(JSON.stringify(result.structuredContent, null, 2));
} finally {
  await client.close();
}
