import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import test, { after, before } from 'node:test';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { exportScxmlDocuments, parseDocumentSet, renderDocuments, svgToPng } from '@inkstick/core';

const source = await readFile(new URL('../examples/parcel-document-set.puml', import.meta.url), 'utf8');
const executable = fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url));
const client = new Client({ name: 'document-collection-checks', version: '1.0.0' });
before(() => client.connect(new StdioClientTransport({ command: process.execPath, args: [executable], stderr: 'pipe' })));
after(() => client.close());
const call = (tool, args = {}) => client.callTool({ name: 'inkstick_' + tool, arguments: args });

test('MCP document-set schema is self-contained and discoverable', async () => {
  const capability = (await call('notations')).structuredContent.documentSets;
  assert.equal(capability.schemaTool, 'inkstick_schema');
  assert.equal(capability.maximumExports, 64);
  const schema = (await call('schema', { kind: 'document-set' })).structuredContent;
  assert.equal(schema.$ref, '#/$defs/DocumentSet');
  assert.ok(schema.$defs.DocumentEntry.properties.diagram.oneOf);
  const child = schema.$defs.Subdiagram.properties.diagram.$ref;
  assert.ok(schema.$defs[child.split('/').at(-1)].oneOf);
});

test('MCP named text validation and bounded visual export keep canonical document metadata', async () => {
  const canonical = parseDocumentSet(source);
  const checked = await call('validate', { diagram: source });
  assert.equal(checked.structuredContent.ok, true);
  const result = await call('render', { diagram: source, format: 'png', renderer: 'excalidraw', document: 'types' });
  assert.equal(result.isError, undefined);
  const [sdk] = await renderDocuments(canonical, { format: 'png', document: 'types', renderer: 'excalidraw' });
  const [output] = result.structuredContent.outputs;
  assert.deepEqual(result.structuredContent.model, canonical);
  assert.deepEqual(output.sourceDocument, sdk.sourceDocument);
  assert.deepEqual(output.artifact, sdk.artifact);
  assert.deepEqual(Buffer.from(result.content[1].data, 'base64'), svgToPng(sdk.svg));
});

test('MCP selected semantic XML matches SDK bytes and preserves the source ID', async () => {
  const arguments_ = { diagram: source, format: 'scxml', scxmlProfile: 'statechart', document: 'events' };
  const result = await call('render', arguments_);
  assert.equal(result.isError, undefined);
  const [sdk] = await exportScxmlDocuments(source, { profile: 'statechart', document: 'events' });
  const [output] = result.structuredContent.outputs;
  assert.deepEqual(output.sourceDocument, sdk.sourceDocument);
  assert.deepEqual(output.artifact, sdk.artifact);
  assert.equal(result.content[1].resource.text, sdk.xml);
  const mixed = await call('render', { ...arguments_, document: undefined });
  assert.equal(mixed.isError, true);
  assert.ok(mixed.structuredContent.diagnostics.some(row => row.code === 'scxml-family'));
});

test('MCP refuses a collection over its render count without returning any resource', async () => {
  const single = parseDocumentSet(source).documents[0].diagram;
  const model = { type: 'document-set', documents: Array.from({ length: 65 }, (_, i) => ({ id: 'd' + i, diagram: single })) };
  const result = await call('render', { diagram: model, format: 'svg' });
  assert.equal(result.isError, true);
  assert.ok(result.structuredContent.diagnostics.some(row => row.message.includes('above maxExports 64')));
  assert.ok(result.content.every(item => item.type === 'text'));
});
