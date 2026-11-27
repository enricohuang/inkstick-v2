import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';

const source = await readFile(new URL('./sequence.ink', import.meta.url), 'utf8');
const executable = fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url));
const client = new Client({ name: 'inkstick-example', version: '1.0.0' });

try {
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [executable] }));
  const response = await client.callTool({
    name: 'inkstick_validate',
    arguments: { diagram: source },
  });
  console.log(JSON.stringify(response.structuredContent, null, 2));
  if (response.structuredContent?.ok !== true) process.exitCode = 1;
} finally {
  await client.close();
}
