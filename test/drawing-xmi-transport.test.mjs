import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile, mkdtemp, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test, { after, before } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import {
  exportXmi, exportXmiDocuments, iterateXmiDocuments, parseDocumentSet,
  planDocumentExports, xmiDialects,
} from '@inkstick/core';

const collection = await readFile(new URL('../examples/drawing-xmi-collection.puml', import.meta.url), 'utf8');
const classSource = 'class Parcel\nclass Ticket\nParcel -- Ticket : issued with';
const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const run = (args, input) => spawnSync(process.execPath, [cli, ...args], { input, encoding: 'utf8' });
const client = new Client({ name: 'drawing-xmi-transport', version: '1.0.0' });
const call = (name, args = {}) => client.callTool({ name: 'inkstick_' + name, arguments: args });
before(() => client.connect(new StdioClientTransport({
  command: process.execPath,
  args: [fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url))],
  stderr: 'pipe',
})));
after(() => client.close());

test('SDK document and page selections share one semantic XMI plan', async () => {
  const options = { dialect: 'script' };
  const rendered = await exportXmiDocuments(collection, options);
  assert.deepEqual(rendered.map(row => [row.family, row.sourceDocument.sourceId, row.artifact.fileName]), [
    ['class', 'catalogue', 'library-types.xmi'], ['sequence', 'pickup', 'parcel-events.xmi'],
  ]);
  const [picked] = await exportXmiDocuments(collection, { ...options, document: 'pickup' });
  assert.equal(picked.xml, rendered[1].xml);
  assert.equal(picked.sourceDocument.number, 2);
  assert.equal(picked.artifact.count, 1);
  const [page] = await exportXmiDocuments(collection, { ...options, page: 2 });
  assert.equal(page.artifact.number, 2);
  assert.equal(page.xml, picked.xml);
  assert.ok(Array.from(planDocumentExports(collection, { format: 'xmi' }).descriptors()).every(desc => desc.page === undefined));
  assert.throws(() => planDocumentExports(collection, { format: 'xmi', pages: 'all' }), /visual pages cannot split/);
});

test('SDK streaming and bounded batches preserve canonical members and output order', async () => {
  const checked = parseDocumentSet(collection);
  const results = [];
  for await (const output of iterateXmiDocuments(checked, { dialect: 'argo' })) results.push(output);
  assert.deepEqual(results, await exportXmiDocuments(collection, { dialect: 'argo' }));
  assert.deepEqual(results.map(row => row.model), checked.documents.map(row => row.diagram));
  await assert.rejects(exportXmiDocuments(collection, { maxExports: 1 }), /above maxExports 1/);
});

test('CLI XMI stdout bytes match the SDK for a selected dialect and source metadata', () => {
  const exported = run(['render', '-', '--format', 'xmi', '--xmi-dialect', 'argo', '--metadata', '--json'], classSource);
  assert.equal(exported.status, 0, exported.stderr);
  assert.equal(exported.stdout, exportXmi(classSource, { dialect: 'argo', metadata: true }).xml);
  assert.ok(JSON.parse(exported.stderr).diagnostics.some(row => row.code === 'xmi-legacy-projection'));
  const invalid = run(['render', '-', '--format', 'xmi', '--xmi-dialect', 'invalid'], classSource);
  assert.equal(invalid.status, 1);
  assert.equal(invalid.stdout, '');
});

test('CLI preflights an entire semantic collection before publishing any selected XML', async () => {
  const destination = await mkdtemp(join(tmpdir(), 'inkstick-xmi-'));
  const unsupported = collection + '\n@startuml(id=activity)\nstart\n:Test parcel;\nstop\n@enduml';
  const blocked = run(['render', '-', '--format', 'xmi', '--output-dir', destination], unsupported);
  assert.equal(blocked.status, 1, blocked.stderr);
  assert.deepEqual(await readdir(destination), []);
  const accepted = run(['render', '-', '--format', 'xmi', '--output-dir', destination], collection);
  assert.equal(accepted.status, 0, accepted.stderr);
  assert.deepEqual((await readdir(destination)).sort(), ['library-types.xmi', 'parcel-events.xmi']);
  const expected = await exportXmiDocuments(collection);
  for (const row of expected) assert.equal(await readFile(join(destination, row.artifact.fileName), 'utf8'), row.xml);
});

test('live MCP lists drawing XMI families and returns the same XML resource as the SDK', async () => {
  const info = (await call('notations')).structuredContent.exports.xmi;
  assert.deepEqual(info.dialects, xmiDialects);
  assert.deepEqual(info.families, ['class', 'object', 'sequence', 'state', 'component', 'package', 'deployment', 'use-case']);
  const result = await call('render', { diagram: classSource, format: 'xmi', xmiDialect: 'argo', metadata: true, renderer: 'excalidraw' });
  assert.equal(result.isError, undefined);
  assert.equal(result.structuredContent.dialect, 'argo');
  assert.equal(result.structuredContent.outputCount, 1);
  assert.equal(result.content[1].resource.mimeType, 'application/vnd.xmi+xml');
  assert.equal(result.content[1].resource.text, exportXmi(classSource, { dialect: 'argo', metadata: true }).xml);
  const doc = new DOMParser().parseFromString(result.content[1].resource.text, 'application/xml');
  assert.equal(doc.documentElement.nodeName, 'XMI');
});

test('live MCP collection XMI preserves source selection and refuses visual page splitting', async () => {
  const selected = await call('render', { diagram: collection, format: 'xmi', document: 'pickup', xmiDialect: 'script' });
  assert.equal(selected.isError, undefined);
  const [expected] = await exportXmiDocuments(collection, { dialect: 'script', document: 'pickup' });
  assert.equal(selected.structuredContent.outputs[0].family, 'sequence');
  assert.deepEqual(selected.structuredContent.outputs[0].artifact, expected.artifact);
  assert.deepEqual(selected.structuredContent.outputs[0].sourceDocument, expected.sourceDocument);
  assert.equal(selected.content[1].resource.text, expected.xml);
  const split = await call('render', { diagram: collection, format: 'xmi', pages: 'all' });
  assert.equal(split.isError, true);
  assert.match(split.structuredContent.diagnostics[0].message, /visual pages cannot split/);
});
