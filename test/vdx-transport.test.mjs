import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';
import { after, before, test } from 'node:test';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, exportFormats, iterateVdxDocuments, renderVdx, renderVdxDocuments, vdxMimeType, vdxNamespace } from '@inkstick/core';

const source = await readFile(new URL('../examples/visio-documents.ink', import.meta.url), 'utf8');
const single = 'title Shelf intake\nclass Parcel';
const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const mcp = fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url));
const run = (input, ...args) => spawnSync(process.execPath, [cli, 'render', '-', ...args], {
  input, encoding: 'utf8', maxBuffer: 8_000_000,
});
const root = xml => new DOMParser({ onError: (_, message) => assert.fail(message) })
  .parseFromString(xml, 'application/xml').documentElement;
const manifest = xml => {
  const value = /Inkstick-Metadata-deflate-base64: ([A-Za-z0-9+/=]+)/.exec(xml)?.[1];
  return value === undefined ? undefined : JSON.parse(inflateRawSync(Buffer.from(value, 'base64')).toString());
};
const client = new Client({ name: 'visio-export-test', version: '1.0.0' });
const call = (name, options = {}) => client.callTool({ name: 'inkstick_' + name, arguments: options });
const callVdx = (diagram, options = {}) => call('render', { diagram, format: 'vdx', ...options });
const resources = response => response.content.filter(entry => entry.type === 'resource').map(entry => entry.resource);
const content = resource => Buffer.from(resource.blob, 'base64').toString('utf8');

before(() => client.connect(new StdioClientTransport({ command: process.execPath, args: [mcp], stderr: 'pipe' })));
after(() => client.close());

test('VDX streams the same named physical and logical selections as the bounded collector', async () => {
  const bounded = await renderVdxDocuments(source);
  const streamed = [];
  for await (const drawing of iterateVdxDocuments(source)) streamed.push(drawing);
  assert.deepEqual(streamed, bounded);
  assert.deepEqual(bounded.map(row => row.artifact.fileName), ['stock.vdx', 'stock_001.vdx', 'route.vdx', 'route_001.vdx']);
  assert.ok(bounded.every(row => row.artifact.format === 'vdx' && row.units === 'Visio inches'));
  assert.ok(bounded.every(row => root(row.xml).getElementsByTagName('Page').length === 1));
});

test('VDX preserves canonical selected metadata and only the selected caption link', async () => {
  const [result] = await renderVdxDocuments(source, { document: 'handoff', page: 2, metadata: true, maxExports: 1 });
  assert.equal(result.artifact.fileName, 'route_001.vdx');
  assert.equal(result.sourceDocument.number, 2);
  assert.equal(manifest(result.xml).document.sourceId, 'handoff');
  assert.equal(result.linkCount, 1);
  assert.match(result.xml, /<Address>#collect<\/Address>/);
  assert.doesNotMatch(result.xml, /<Address>#submit<\/Address>/);
});

test('VDX validates collector bounds and can preserve whole input drawings', async () => {
  await assert.rejects(renderVdxDocuments(source, { maxExports: 1 }), /maxExports/);
  await assert.rejects(renderVdxDocuments(source, { maxExports: 1.5 }), /positive safe integer/);
  await assert.rejects(renderVdxDocuments(source, { page: 5 }), /1 through 4/);
  assert.deepEqual((await renderVdxDocuments(source, { pages: 'whole' })).map(result => result.artifact.fileName),
    ['stock.vdx', 'route.vdx']);
  const [fromBuilder] = await renderVdxDocuments(diagram('class').class('Bay'), { renderer: 'excalidraw' });
  assert.ok(fromBuilder.glyphCount > 0);
});

test('CLI infers .vdx and preserves authored inches despite PNG scale arguments', async () => {
  const scratch = await mkdtemp(join(tmpdir(), 'inkstick-vdx-cli-'));
  try {
    const path = join(scratch, 'shelf.vdx');
    const renderer = 'excalidraw';
    const chosen = await renderVdx(single, { renderer, metadata: true });
    const result = run(single, '-o', path, '--renderer', renderer, '--metadata', '--scale', '2.25');
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stderr, / in → /);
    assert.equal(await readFile(path, 'utf8'), chosen.xml);
  } finally { await rm(scratch, { recursive: true, force: true }); }
});

test('CLI writes one selected drawing to stdout and named drawings to a directory', async () => {
  const sourceOptions = { document: 'handoff', page: 2, metadata: true };
  const [want] = await renderVdxDocuments(source, sourceOptions);
  const selected = run(source, '--format', 'vdx', '--document', 'handoff', '--page', '2', '--metadata');
  assert.equal(selected.status, 0, selected.stderr);
  assert.equal(selected.stdout, want.xml);
  const missingTarget = run(source, '--format', 'vdx');
  assert.equal(missingTarget.status, 1);
  assert.match(missingTarget.stderr, /Multiple document outputs/);
  const scratch = await mkdtemp(join(tmpdir(), 'inkstick-vdx-pages-'));
  try {
    const rows = await renderVdxDocuments(source);
    const result = run(source, '--format', 'vdx', '--output-dir', scratch);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual((await readdir(scratch)).sort(), rows.map(entry => entry.artifact.fileName).sort());
    for (const row of rows) assert.equal(await readFile(join(scratch, row.artifact.fileName), 'utf8'), row.xml);
  } finally { await rm(scratch, { recursive: true, force: true }); }
});

test('MCP advertises VDX and returns the same whole drawing and structured counts as the SDK', async () => {
  assert.ok(exportFormats.includes('vdx'));
  const notations = (await call('notations')).structuredContent.exports;
  assert.equal(notations.vdx.format, 'vdx');
  const expectation = await renderVdx(single, { renderer: 'inkstick' });
  const result = await callVdx(single, { scale: 2.25 });
  assert.equal(result.isError ?? false, false);
  const [resource] = resources(result), data = result.structuredContent;
  assert.equal(resource.mimeType, vdxMimeType);
  assert.match(resource.uri, /\/diagram\.vdx$/);
  assert.equal(content(resource), expectation.xml);
  assert.deepEqual([data.width, data.height, data.outputUnits, data.scale],
    [expectation.width, expectation.height, expectation.units, 1]);
  assert.deepEqual(data.vdx, { shapeCount: expectation.shapeCount, pathCount: expectation.pathCount,
    glyphCount: expectation.glyphCount, linkCount: expectation.linkCount, fallbacks: expectation.fallbacks });
});

test('MCP selects a named VDX page, and physical page layouts share the same units', async () => {
  const options = { document: 'handoff', page: 2, renderer: 'excalidraw', metadata: true };
  const [expected] = await renderVdxDocuments(source, options);
  const selected = await callVdx(source, options);
  assert.equal(selected.isError ?? false, false);
  assert.equal(selected.structuredContent.outputCount, 1);
  assert.equal(selected.structuredContent.outputs[0].artifact.fileName, 'route_001.vdx');
  assert.equal(selected.structuredContent.outputs[0].outputUnits, 'Visio inches');
  assert.equal(selected.structuredContent.outputs[0].vdx.linkCount, 1);
  assert.equal(content(resources(selected)[0]), expected.xml);
  const physical = await callVdx('page 2x1\nclass Parcel');
  assert.equal(physical.isError ?? false, false);
  assert.equal(physical.structuredContent.outputs.length, 2);
  for (const resource of resources(physical)) assert.equal(root(content(resource)).namespaceURI, vdxNamespace);
});

test('every canonical diagram family converts through both measured VDX renderers', async () => {
  const exemplars = ['class', 'object', 'component', 'composite-structure', 'package-diagram', 'deployment',
    'use-case', 'profile', 'activity', 'state', 'communication', 'interaction-overview', 'flowchart', 'sequence', 'timing'];
  for (const name of exemplars) {
    const model = JSON.parse(await readFile(new URL(`../examples/${name}.json`, import.meta.url), 'utf8'));
    for (const renderer of ['inkstick', 'excalidraw']) {
      const drawing = await renderVdx(model, { renderer });
      assert.ok(drawing.pathCount > 0 && drawing.glyphCount > 0, name + '/' + renderer);
      assert.equal(root(drawing.xml).namespaceURI, vdxNamespace);
    }
  }
});
