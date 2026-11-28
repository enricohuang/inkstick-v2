import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { fontFamily } from '@inkstick/core';

const diagram = await readFile(new URL('./registered-font-inline.ink', import.meta.url), 'utf8');
const bytes = await readFile(new URL('../assets/fonts/InkstickMono-Regular.ttf', import.meta.url));
const fonts = { Editorial: fontFamily([bytes], { source: 'InkstickMono-Regular.ttf' }) };
const client = new Client({ name: 'registered-font-example', version: '1.0.0' });
await client.connect(new StdioClientTransport({
  command: process.execPath,
  args: [fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url))],
}));
try {
  const response = await client.callTool({
    name: 'inkstick_render',
    arguments: { diagram, preprocess: { fonts }, format: 'svg' },
  });
  if (response.isError) throw new Error(JSON.stringify(response.structuredContent ?? response.content));
  const svg = response.content.find(row => row.type === 'resource' && row.resource.mimeType === 'image/svg+xml');
  if (!svg) throw new Error('The document did not produce an SVG.');
  process.stdout.write(Buffer.from(svg.resource.blob, 'base64'));
} finally {
  await client.close();
}
