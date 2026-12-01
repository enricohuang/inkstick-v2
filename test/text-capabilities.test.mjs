import assert from 'node:assert/strict';
import { access } from 'node:fs/promises';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { parseText, sourceLanguage, textCapabilities, textDiagramTypes } from '@inkstick/core';

const entry = fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url));
const client = new Client({ name: 'text-capability-inventory', version: '1.0.0' });
const notations = arguments_ => client.callTool({ name: 'inkstick_notations', arguments: arguments_ });
before(() => client.connect(new StdioClientTransport({ command: process.execPath, args: [entry], stderr: 'pipe' })));
after(() => client.close());

test('each discovered source family has a runnable source sample and existing references', async () => {
  assert.equal(textCapabilities.types, textDiagramTypes);
  assert.deepEqual(Object.keys(textCapabilities.examples), textDiagramTypes);
  for (const family of textDiagramTypes) assert.equal(parseText(textCapabilities.examples[family]).type, family);
  assert.equal(textCapabilities.styles.properties, sourceLanguage.cssProperties);
  for (const reference of [textCapabilities.reference, textCapabilities.documentSets.reference,
    textCapabilities.documentSets.structuralPages.reference, textCapabilities.pagination.reference, textCapabilities.text.reference]) {
    await access(new URL('../' + reference, import.meta.url));
  }
});

test('the public MCP notations report carries the profile-filtered compact language', async () => {
  const modern = (await notations({ umlVersion: '2.5.1' })).structuredContent.text;
  assert.deepEqual(modern.types, textCapabilities.types);
  assert.equal(modern.examples.sequence, textCapabilities.examples.sequence);
  assert.ok(modern.sequence.includes('combined fragments'));
  const legacy = (await notations({ umlVersion: '1.5' })).structuredContent.text;
  assert.ok(!legacy.sequence.includes('combined fragments'));
  assert.ok(!legacy.structural.some(topic => topic.startsWith('port ')));
  assert.deepEqual(Object.keys(legacy.examples), legacy.types);
});
