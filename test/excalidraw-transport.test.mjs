import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import {
  diagram, excalidrawMimeType, exportFormats, extractDiagramMetadata, extractSource, iterateExcalidrawDocuments,
  parseDiagram, renderExcalidraw,
} from '@inkstick/core';

const source = 'class Shelf\nclass Parcel\nShelf --> Parcel : contains';
const packet = await readFile(new URL('../examples/visio-documents.ink', import.meta.url), 'utf8');
const cli = new URL('../dist/cli.js', import.meta.url).pathname;
const mcp = new URL('../dist/mcp-cli.js', import.meta.url).pathname;
const client = new Client({ name: 'editable-scene-transport', version: '1.0.0' });
const call = (name, args = {}) => client.callTool({ name: 'inkstick_' + name, arguments: args });
const resources = result => result.content.filter(item => item.type === 'resource').map(item => item.resource);
const content = resource => Buffer.from(resource.blob, 'base64').toString('utf8');
const run = (input, args) => spawnSync(process.execPath, [cli, ...args], { input, encoding: 'utf8', maxBuffer: 8_000_000 });
const rows = async (input, options) => {
  const result = [];
  for await (const row of iterateExcalidrawDocuments(input, options)) result.push(row);
  return result;
};

before(() => client.connect(new StdioClientTransport({ command: process.execPath, args: [mcp], stderr: 'pipe' })));
after(() => client.close());

test('SDK scene rendering shares text, JSON and builder geometry with canonical recovery', async () => {
  const text = await renderExcalidraw(source);
  const canonical = JSON.parse(JSON.stringify(parseDiagram(source)));
  const json = await renderExcalidraw(canonical);
  const built = diagram('class').class('Shelf').class('Parcel');
  const builder = await renderExcalidraw(built);
  assert.equal(text.renderer, 'excalidraw');
  assert.equal(extractSource(text.json), source);
  assert.deepEqual(extractDiagramMetadata(json.json).model, canonical);
  assert.deepEqual(text.scene.elements.slice(1), json.scene.elements.slice(1));
  assert.deepEqual(extractDiagramMetadata(builder.json).model, parseDiagram(built.build()));
});

test('Scene source and renderer defaults are independently overridable', async () => {
  const privateCopy = await renderExcalidraw(source, { metadata: false });
  assert.equal(extractDiagramMetadata(privateCopy.json), undefined);
  assert.ok(privateCopy.scene.elements.some(element => element.type === 'text'));
  const rough = await renderExcalidraw(source, { renderer: 'inkstick' });
  assert.equal(extractDiagramMetadata(rough.json).renderer, 'inkstick');
  assert.ok(rough.sidecar.fallbacks.some(fallback => fallback.text === 'Shelf'));
  assert.ok(rough.scene.elements.some(element => element.type === 'line'));
});

test('Document streaming keeps a physical grid whole by default and retains logical breaks', async () => {
  const automatic = await rows(packet);
  assert.deepEqual(automatic.map(row => row.artifact.fileName), ['stock.excalidraw', 'route.excalidraw', 'route_001.excalidraw']);
  assert.deepEqual((await rows(packet, { pages: 'all' })).map(row => row.artifact.fileName),
    ['stock.excalidraw', 'stock_001.excalidraw', 'route.excalidraw', 'route_001.excalidraw']);
  const last = automatic.at(-1);
  assert.equal(last.artifact.format, 'excalidraw');
  assert.equal(last.sourceDocument.sourceId, 'handoff');
  assert.equal(extractDiagramMetadata(last.json).document.sourceId, 'handoff');
  assert.equal(extractDiagramMetadata(last.json).model.events.filter(event => event.type === 'message').length, 2);
});

test('Selected physical pages and builder documents retain their whole canonical source', async () => {
  const model = { type: 'class', nodes: [{ id: 'Shelf', kind: 'class' }], exportOptions: { pages: { columns: 2, rows: 1 } } };
  const [selected] = await rows(model, { page: 2 });
  assert.equal(selected.artifact.fileName, 'diagram_001.excalidraw');
  assert.equal(selected.page.number, 2);
  assert.deepEqual(extractDiagramMetadata(selected.json).model, parseDiagram(model));
  const [built] = await rows(diagram('class').class('Bin'), { metadata: false });
  assert.ok(built.scene.elements.some(element => element.text === 'Bin'));
  assert.equal(extractDiagramMetadata(built.json), undefined);
});

test('CLI infers the scene extension, retains source, and honors metadata opt-out', async () => {
  const scratch = await mkdtemp(join(tmpdir(), 'inkstick-scene-transport.'));
  try {
    const path = join(scratch, 'shelf.excalidraw');
    const exported = run(source, ['render', '-', '-o', path]);
    assert.equal(exported.status, 0, exported.stderr);
    const expected = await renderExcalidraw(source);
    assert.equal(await readFile(path, 'utf8'), expected.json);
    const recovered = run(undefined, ['extract', path, '--model']);
    assert.equal(recovered.status, 0, recovered.stderr);
    assert.deepEqual(JSON.parse(recovered.stdout), parseDiagram(source));
    const hidden = run(source, ['render', '-', '--format', 'excalidraw', '--no-metadata']);
    assert.equal(hidden.status, 0, hidden.stderr);
    assert.equal(extractDiagramMetadata(hidden.stdout), undefined);
  } finally { await rm(scratch, { recursive: true, force: true }); }
});

test('CLI writes the same named scene files as the SDK planner', async () => {
  const scratch = await mkdtemp(join(tmpdir(), 'inkstick-scene-documents.'));
  try {
    const exported = run(packet, ['render', '-', '--format', 'excalidraw', '--output-dir', scratch, '--pages', 'all']);
    assert.equal(exported.status, 0, exported.stderr);
    const expected = await rows(packet, { pages: 'all' });
    assert.deepEqual((await readdir(scratch)).sort(), expected.map(row => row.artifact.fileName).sort());
    for (const row of expected) assert.equal(await readFile(join(scratch, row.artifact.fileName), 'utf8'), row.json);
  } finally { await rm(scratch, { recursive: true, force: true }); }
});

test('Live MCP reports the scene format, native elements and recoverable source', async () => {
  assert.ok(exportFormats.includes('excalidraw'));
  const info = (await call('notations')).structuredContent;
  assert.equal(info.exports.excalidraw.defaultRenderer, 'excalidraw');
  assert.equal(info.sourceMetadata.sceneDefault, true);
  const result = await call('render', { diagram: source, format: 'excalidraw' });
  assert.equal(result.isError ?? false, false, JSON.stringify(result.structuredContent));
  const [resource] = resources(result);
  assert.equal(resource.mimeType, excalidrawMimeType);
  assert.match(resource.uri, /diagram\.excalidraw$/);
  const expected = await renderExcalidraw(source);
  assert.equal(content(resource), expected.json);
  assert.equal(result.structuredContent.renderer, 'excalidraw');
  assert.equal(result.structuredContent.scene.elementCount, expected.scene.elements.length);
  assert.ok(result.structuredContent.scene.editableTextCount > 0);
  const recovered = await call('extract', { format: 'excalidraw', image: content(resource) });
  assert.equal(recovered.isError ?? false, false);
  assert.deepEqual(recovered.structuredContent.metadata, expected.sidecar.metadata);
});

test('Live MCP selects a named scene page and keeps explicit renderer/metadata options', async () => {
  const options = { document: 'handoff', page: 2, renderer: 'inkstick', metadata: false };
  const expected = (await rows(packet, options))[0];
  const result = await call('render', { diagram: packet, format: 'excalidraw', ...options });
  assert.equal(result.isError ?? false, false, JSON.stringify(result.structuredContent));
  const data = result.structuredContent;
  assert.equal(data.renderer, 'inkstick');
  assert.equal(data.outputCount, 1);
  assert.equal(data.outputs[0].artifact.fileName, 'route_001.excalidraw');
  assert.ok(data.outputs[0].scene.mediaCount > 0);
  const [resource] = resources(result);
  assert.equal(content(resource), expected.json);
  assert.equal(extractDiagramMetadata(expected.json), undefined);
});
