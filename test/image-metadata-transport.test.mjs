import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { extractDiagramMetadata, parseText, renderDocuments, renderPng, renderSvg, svgToPng } from '@inkstick/core';

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const server = fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url));
const client = new Client({ name: 'image-metadata-transport', version: '1.0.0' });
const call = (name, args) => client.callTool({ name: 'inkstick_' + name, arguments: args });
const run = (argv, input) => spawnSync(process.execPath, [cli, ...argv], { input, maxBuffer: 4_000_000 });
const source = '\uFEFFDesk -> Locker: récupération\r\nLocker --> Desk: 🔑\r\n';
const collection = await readFile(new URL('../examples/sequence-page-collection.ink', import.meta.url), 'utf8');

before(() => client.connect(new StdioClientTransport({ command: process.execPath, args: [server], stderr: 'pipe' })));
after(() => client.close());

test('CLI metadata-bearing PNG matches SDK and extracts exact text, expansion and canonical JSON', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'inkstick-extract-'));
  try {
    const path = join(directory, 'pickup.png');
    const options = { metadata: true, renderer: 'excalidraw' };
    const result = run(['render', '-', '--format', 'png', '--renderer', 'excalidraw', '--metadata', '-o', path], source);
    assert.equal(result.status, 0, result.stderr.toString());
    const png = await readFile(path);
    assert.deepEqual(png, await renderPng(source, options));
    const checked = run(['extract', path]);
    assert.equal(checked.status, 0, checked.stderr.toString());
    assert.deepEqual(checked.stdout, Buffer.from(source));
    assert.equal(run(['extract', path, '--expanded']).stdout.toString(), source.slice(1).replaceAll('\r\n', '\n'));
    assert.deepEqual(JSON.parse(run(['extract', path, '--model']).stdout), parseText(source));
    assert.deepEqual(JSON.parse(run(['extract', path, '--json']).stdout), extractDiagramMetadata(png));
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('CLI rejects a missing record, incorrect selection, and incompatible options', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'inkstick-extract-'));
  try {
    const path = join(directory, 'pickup.svg');
    const result = run(['render', '-', '--no-metadata', '-o', path], source);
    assert.equal(result.status, 0, result.stderr.toString());
    assert.equal(extractDiagramMetadata(await readFile(path)), undefined);
    const checked = run(['extract', path, '--json']);
    assert.equal(checked.status, 1);
    assert.equal(JSON.parse(checked.stderr).diagnostics[0].code, 'metadata-missing');
    assert.equal(run(['extract', path, '--json', '--expanded']).status, 1);
    assert.equal(run(['render', '-', '--metadata', '--no-metadata'], source).status, 1);
    const textOnly = '<svg><' + '?plantuml-src ~h61202d3e2062?></svg>';
    await writeFile(path, textOnly);
    assert.equal(run(['extract', path, '--model']).status, 1);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
});

test('SDK, CLI and live MCP produce identical selected document SVG and PNG metadata', async () => {
  const options = { document: 'interaction', page: 2, metadata: true };
  for (const format of ['svg', 'png']) {
    const [view] = await renderDocuments(collection, { ...options, format });
    const expected = format === 'svg' ? Buffer.from(view.svg) : svgToPng(view.svg);
    const result = run(['render', '-', '--document', 'interaction', '--page', '2', '--format', format, '--metadata'], collection);
    assert.equal(result.status, 0, result.stderr.toString());
    assert.deepEqual(result.stdout, expected);
    const reply = await call('render', { diagram: collection, format, ...options });
    assert.equal(reply.isError, undefined);
    const generated = format === 'svg' ? reply.content[1].resource.blob : reply.content[1].data;
    assert.deepEqual(Buffer.from(generated, 'base64'), expected);
    const image = format === 'svg' ? expected.toString() : generated;
    const extracted = await call('extract', { format, image });
    assert.deepEqual(extracted.structuredContent, { ok: true, metadata: extractDiagramMetadata(expected) });
    assert.deepEqual(extracted.structuredContent.metadata.document, view.sourceDocument);
  }
});

test('live MCP discovers extraction and refuses malformed or missing passive image data', async () => {
  const capabilities = (await call('notations', {})).structuredContent.sourceMetadata;
  assert.equal(capabilities.extractTool, 'inkstick_extract');
  assert.equal(capabilities.maxImageBytes, 16_000_000);
  const svg = await renderSvg(source);
  const known = await call('render', { diagram: source, format: 'svg', metadata: true });
  const image = Buffer.from(known.content[1].resource.blob, 'base64').toString();
  assert.equal(extractDiagramMetadata(image).source, source);
  for (const [format, image, code] of [
    ['svg', svg, 'metadata-missing'],
    ['png', 'data:image/png;base64,AAAA', 'metadata-malformed'],
    ['png', 'AB==', 'metadata-malformed'],
    ['png', 'AAAA', 'metadata-malformed'],
  ]) {
    const reply = await call('extract', { format, image });
    assert.equal(reply.isError, true);
    assert.equal(reply.structuredContent.diagnostics[0].code, code);
  }
});
