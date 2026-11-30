import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';

const catalog = {
  themes: { harbor: '!include page.iuml' },
  themeModules: { 'page.iuml': 'title Dispatch review\nskinparam BackgroundColor #f0f8fc' },
  standardLibraries: {
    warehouse: { version: '1.2', modules: { 'queue.iuml': 'class LoadingQueue' } },
  },
};
const client = new Client({ name: 'dispatch-catalog-example', version: '1.0.0' });
const transport = new StdioClientTransport({
  command: process.execPath,
  args: [fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url))],
});
await client.connect(transport);
try {
  const result = await client.callTool({
    name: 'inkstick_render',
    arguments: {
      diagram: '!theme harbor\n!include <warehouse/queue>', preprocess: { catalog }, format: 'svg',
    },
  });
  const svg = result.content.find(item => item.type === 'resource')?.resource;
  if (result.isError || !svg || !('blob' in svg)) throw new Error(JSON.stringify(result.structuredContent));
  process.stdout.write(Buffer.from(svg.blob, 'base64'));
} finally {
  await client.close();
}
