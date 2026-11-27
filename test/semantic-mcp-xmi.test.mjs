import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import {
  eclipseUml2XmiProfile, exportUmlDiagramXmi, nativeXmiProfile, parseUmlModelJson,
  prepareSemanticXmiExportArtifacts, prepareSemanticXmiImportArtifacts, semanticXmiProfiles, umlDiagramXmiProfile,
} from '@inkstick/core';
import { auditedDiagram } from '../examples/semantic/diagram-audit-xmi.mjs';
import { libraryInterchange } from '../examples/semantic/diagram-library-xmi.mjs';

const executable = fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url));
const client = new Client({ name: 'inkstick-xml-controls', version: '1.0.0' });
const call = (name, args = {}) => client.callTool({ name: 'inkstick_' + name, arguments: args });
const options = { profile: umlDiagramXmiProfile };

before(() => client.connect(new StdioClientTransport({
  command: process.execPath, args: [executable], stderr: 'pipe',
})));
after(() => client.close());

function checkArtifacts(result, expected) {
  assert.equal(result.isError, undefined);
  const data = result.structuredContent;
  assert.deepEqual(data.manifest, expected.manifest);
  assert.equal(data.artifacts.length, expected.files.length);
  assert.equal(result.content.length, expected.files.length + 1);
  const manifestHash = expected.files.find(({ fileName }) => fileName === 'manifest.json').sha256;
  for (const [index, file] of expected.files.entries()) {
    const item = data.artifacts[index];
    const block = result.content[index + 1];
    assert.deepEqual(item, {
      fileName: file.fileName, mimeType: file.mimeType, bytes: file.bytes, sha256: file.sha256,
      uri: 'inkstick://native-xmi/' + manifestHash + '/' + file.fileName,
    });
    assert.equal(block.type, 'resource');
    assert.equal(block.resource.uri, item.uri);
    assert.equal(block.resource.text, file.content);
    assert.equal(createHash('sha256').update(block.resource.text, 'utf8').digest('hex'), item.sha256);
  }
}

test('live MCP advertises all explicit XMI profiles and discovers the shared tools', async () => {
  const { tools } = await client.listTools();
  const tool = tools.find(({ name }) => name === 'inkstick_semantic_xmi_export');
  assert.deepEqual(tool.inputSchema.properties.profile.enum, semanticXmiProfiles);
  assert.equal(tool.annotations.readOnlyHint, true);
  const semantics = (await call('notations')).structuredContent.nativeSemantics;
  assert.equal(semantics.diagramInterchange.profile, umlDiagramXmiProfile);
  assert.equal(semantics.modelInterchange.vendorAdapters[0].profile, eclipseUml2XmiProfile);
  assert.equal(semantics.diagramInterchange.importTool, 'inkstick_semantic_xmi_import');
});

test('live export returns the same UMLDI primary data, hashes, and optional schemas as the SDK', async () => {
  const model = libraryInterchange();
  const settings = { ...options, includeSchemas: true };
  const expected = prepareSemanticXmiExportArtifacts(model, settings);
  const result = await call('semantic_xmi_export', { model, ...settings });
  checkArtifacts(result, expected);
  assert.deepEqual(result.structuredContent.bundle, expected.bundle);
  assert.equal(result.structuredContent.artifacts.filter(({ fileName }) => fileName.endsWith('.xsd')).length, 8);
});

test('live import accepts primary XML alone and returns canonical diagrams and source locations', async () => {
  const { profile, resources } = exportUmlDiagramXmi(libraryInterchange(), options);
  const exchange = { profile, resources };
  const expected = prepareSemanticXmiImportArtifacts(exchange, { includeSchemas: true });
  const result = await call('semantic_xmi_import', { exchange, includeSchemas: true });
  checkArtifacts(result, expected);
  assert.deepEqual(result.structuredContent.document, expected.imported.document);
  assert.deepEqual(result.structuredContent.origins, expected.imported.origins);
});

test('MCP restores one active base role per primary UMLDI stereotype object', async () => {
  const exported = await call('semantic_xmi_export', { model: auditedDiagram(), ...options, diagramProfiles: true });
  assert.equal(exported.isError, undefined);
  const { profile, resources } = exported.structuredContent.bundle;
  const imported = await call('semantic_xmi_import', {
    exchange: { profile, resources }, diagramProfiles: true, expandedProfiles: true,
  });
  assert.equal(imported.isError, undefined);
  const instances = imported.structuredContent.document.model.profileData.instances;
  assert.deepEqual(instances.map(s => [s.base.ref, s.baseProperties.length]), [['Dispatch', 1], ['Customer', 1]]);
});

test('MCP rejects mode mismatches and budget exhaustion without publishing any artifacts', async () => {
  const model = libraryInterchange();
  const results = await Promise.all([
    call('semantic_xmi_export', { model, profile: nativeXmiProfile }),
    call('semantic_xmi_export', { model, ...options, maxSteps: 1 }),
  ]);
  assert.deepEqual(results.map(result => result.structuredContent.status), ['rejected', 'inconclusive']);
  for (const result of results) {
    assert.equal(result.isError, true);
    assert.equal(result.content.length, 1);
    assert.equal(result.content[0].type, 'text');
    assert.equal(result.structuredContent.artifacts, undefined);
  }
});

test('native and Eclipse core modes remain available on the shared MCP tools', async () => {
  const model = libraryInterchange().model;
  for (const profile of [nativeXmiProfile, eclipseUml2XmiProfile]) {
    const expected = prepareSemanticXmiExportArtifacts(model, { profile });
    const exported = await call('semantic_xmi_export', { model, profile });
    checkArtifacts(exported, expected);
    const imported = await call('semantic_xmi_import', { exchange: exported.structuredContent.bundle });
    assert.equal(imported.isError, undefined);
    assert.deepEqual(imported.structuredContent.model, parseUmlModelJson(model));
  }
});
