import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { createRenderFingerprint, extractDiagramMetadata, inlineImage, parseText, withRenderFingerprint } from '@inkstick/core';

test('MCP text validation, rendering and freshness reuse supplied image snapshots', async () => {
  const client = new Client({ name: 'snapshot-test', version: '1.0.0' });
  await client.connect(new StdioClientTransport({
    command: process.execPath, args: [fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url))],
  }));
  const diagram = 'title Intake <img:seal.svg>\nclass Dispatch';
  const seal = inlineImage('<svg xmlns="http://www.w3.org/2000/svg" width="3" height="3"><rect width="3" height="3" fill="#4a6281"/></svg>');
  const preprocess = { images: { 'seal.svg': seal } };
  try {
    const missing = await client.callTool({ name: 'inkstick_validate', arguments: { diagram } });
    assert.equal(missing.structuredContent.ok, true);
    assert.ok(missing.structuredContent.diagnostics.some(diagnostic => diagnostic.code === 'rich-image-missing'));
    const available = await client.callTool({ name: 'inkstick_validate', arguments: { diagram, preprocess } });
    assert.equal(available.structuredContent.ok, true);
    assert.deepEqual(available.structuredContent.diagnostics, []);
    const rendered = await client.callTool({ name: 'inkstick_render', arguments: {
      diagram, preprocess, format: 'svg', metadata: true,
    } });
    const resource = rendered.content.find(row => row.type === 'resource' && row.resource.mimeType === 'image/svg+xml');
    assert.ok(resource && !rendered.isError, JSON.stringify(rendered.structuredContent));
    const image = Buffer.from(resource.resource.blob, 'base64').toString();
    assert.deepEqual(extractDiagramMetadata(image).model.images['seal.svg'], seal);
    const fingerprint = createRenderFingerprint(parseText(diagram, preprocess));
    const checked = await client.callTool({ name: 'inkstick_check_freshness', arguments: {
      diagram, preprocess, format: 'svg', image: withRenderFingerprint(image, fingerprint),
    } });
    assert.ok(!checked.isError, JSON.stringify(checked.structuredContent));
    assert.equal(checked.structuredContent.reason, 'fresh');
  } finally {
    await client.close();
  }
});
