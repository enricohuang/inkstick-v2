import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { inlineImage } from '@inkstick/core';

const diagram = await readFile(new URL('source-inline-images.ink', import.meta.url), 'utf8');
const filename = 'image-assets/dock-mark.svg';
const snapshot = inlineImage(await readFile(new URL(filename, import.meta.url), 'utf8'));
const client = new Client({ name: 'image-snapshot-example', version: '1.0.0' });
const transport = new StdioClientTransport({
  command: process.execPath,
  args: [fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url))],
});
await client.connect(transport);
try {
  const response = await client.callTool({ name: 'inkstick_render', arguments: {
    diagram, format: 'svg', preprocess: { images: { [filename]: snapshot } },
  } });
  if (response.isError) throw new Error(JSON.stringify(response.structuredContent));
  const drawing = response.content.find(row => row.type === 'resource' && row.resource.mimeType === 'image/svg+xml');
  if (!drawing) throw new Error('Expected an SVG resource.');
  process.stdout.write(Buffer.from(drawing.resource.blob, 'base64'));
} finally {
  await client.close();
}
