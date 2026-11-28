import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';

const diagram = await readFile(new URL('./configured-source/dispatch.ink', import.meta.url), 'utf8');
const content = await readFile(new URL('./configured-source/panels.cfg', import.meta.url), 'utf8');
const transport = new StdioClientTransport({
  command: process.execPath,
  args: [fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url))],
});
const client = new Client({ name: 'configured-source-example', version: '1.0.0' });
await client.connect(transport);
try {
  const response = await client.callTool({
    name: 'inkstick_render',
    arguments: {
      diagram, format: 'svg', document: 'HANDOFF',
      preprocess: { sourceName: 'dispatch.ink', configurations: [{ id: 'panels.cfg', source: content }] },
    },
  });
  if (response.isError) throw new Error(JSON.stringify(response.structuredContent));
  const image = response.content.find(row => row.type === 'resource' && row.resource.mimeType === 'image/svg+xml');
  if (!image) throw new Error('The selected document did not produce an SVG.');
  process.stdout.write(Buffer.from(image.resource.blob, 'base64'));
} finally {
  await client.close();
}
