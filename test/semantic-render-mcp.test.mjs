import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { prepareNativeClassViewArtifacts } from '@inkstick/core';
import { libraryAssociationWorkspace } from '../examples/semantic/library-association-view.mjs';

const executable = fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url));
const client = new Client({ name: 'native-class-view-consumer', version: '1.0.0' });
const name = 'inkstick_semantic_render';
const workspace = libraryAssociationWorkspace();
const view = 'loan-details';
const input = { workspace, view, showAssociations: true };

before(() => client.connect(new StdioClientTransport({ command: process.execPath, args: [executable], stderr: 'pipe' })));
after(() => client.close());

const call = options => client.callTool({ name, arguments: { ...input, ...options } });

test('tool discovery identifies native render capability, options and read-only transport', async () => {
  const { tools } = await client.listTools();
  const tool = tools.find(tool => tool.name === name);
  assert.equal(tool.annotations.readOnlyHint, true);
  assert.equal(tool.inputSchema.properties.showAssociations.type, 'boolean');
  assert.ok(tool.inputSchema.properties.umlDi);
  const result = await client.callTool({ name: 'inkstick_notations', arguments: {} });
  assert.equal(result.structuredContent.nativeSemantics.classViewTool, name);
  assert.equal(result.structuredContent.nativeSemantics.diagramInterchange.structuralBridge.tool, name);
});

test('live stdio returns the same SVG and UMLDI file bytes as the SDK', async () => {
  const options = { renderer: 'excalidraw', umlDi: { resource: 'urn:example:stdio-loans', diagramId: 'Loans' } };
  const result = await call(options);
  assert.equal(result.isError, undefined);
  const expected = await prepareNativeClassViewArtifacts(workspace, view, { showAssociations: true, ...options });
  assert.deepEqual(result.structuredContent.manifest, expected.manifest);
  for (const [index, artifact] of result.structuredContent.artifacts.entries()) {
    assert.equal(result.content[index + 1].type, 'resource');
    const { resource } = result.content[index + 1];
    assert.equal(resource.uri, artifact.uri);
    assert.equal(resource.mimeType, expected.files[index].mimeType);
    assert.equal(resource.text, expected.files[index].content);
    assert.equal(artifact.sha256, createHash('sha256').update(resource.text).digest('hex'));
  }
});

test('PNG transport returns a decodable image tied to its manifest', async () => {
  const result = await call({ format: 'png' });
  const image = result.content[1];
  assert.equal(image.type, 'image');
  assert.equal(image.mimeType, 'image/png');
  const bytes = Buffer.from(image.data, 'base64');
  const receipt = result.structuredContent.artifacts.find(file => file.fileName === 'view.png');
  assert.equal(bytes.length, receipt.bytes);
  assert.equal(createHash('sha256').update(bytes).digest('hex'), receipt.sha256);
  assert.deepEqual([...bytes.slice(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
});

test('located native diagnostics report invalid requests and exhausted mapping without artifacts', async () => {
  const unsupported = await call({ showAssociations: false });
  assert.equal(unsupported.isError, true);
  assert.equal(unsupported.structuredContent.status, 'rejected');
  assert.equal(unsupported.structuredContent.diagnostics[0].code, 'native-class-metaclass-unavailable');
  assert.equal(unsupported.content.length, 1);
  const exhausted = await call({ umlDi: { resource: 'urn:example:stdio-limit', maxSteps: 1 } });
  assert.equal(exhausted.isError, true);
  assert.equal(exhausted.structuredContent.status, 'inconclusive');
  assert.equal(exhausted.structuredContent.diagnostics[0].code, 'native-validation-work-budget-exhausted');
  assert.equal(exhausted.content.length, 1);
});
