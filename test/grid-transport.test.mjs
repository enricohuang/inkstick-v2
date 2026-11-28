import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile, mkdtemp, readdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test, { after, before } from 'node:test';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { parseText, renderDocuments, renderPage, renderPages, renderSvg, svgToPng } from '@inkstick/core';

const source = 'page 2x2\nskinparam pageMargin 2\nclass Desk\nclass Parcel\nDesk -- Parcel';
const grouped = await readFile(new URL('../examples/grid-pages.ink', import.meta.url), 'utf8');
const cwd = await mkdtemp(join(tmpdir(), 'inkstick-grid-transport-'));
const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const run = (args, input = source) => spawnSync(process.execPath, [cli, ...args], { input, cwd, encoding: 'utf8' });
const client = new Client({ name: 'grid-transport', version: '1.0.0' });
const call = (name, args = {}) => client.callTool({ name: 'inkstick_' + name, arguments: args });
before(() => client.connect(new StdioClientTransport({
  command: process.execPath, args: [fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url))], stderr: 'pipe',
})));
after(() => client.close());

test('CLI automatically names the physical tiles of a single PNG request', async () => {
  const target = join(cwd, 'tiles', 'diagram.png');
  const result = run(['render', '-', '-o', target]);
  assert.equal(result.status, 0, result.stderr);
  assert.deepEqual((await readdir(join(cwd, 'tiles'))).sort(), [
    'diagram.png', 'diagram_001.png', 'diagram_002.png', 'diagram_003.png',
  ]);
  const pages = await renderPages(source);
  for (const [index, name] of ['diagram.png', 'diagram_001.png', 'diagram_002.png', 'diagram_003.png'].entries())
    assert.deepEqual(await readFile(join(cwd, 'tiles', name)), svgToPng(pages[index].svg));
});

test('CLI SVG is whole by default and an explicit output page can select a tile', async () => {
  const whole = run(['render', '-', '--format', 'svg']);
  assert.equal(whole.status, 0, whole.stderr);
  assert.equal(whole.stdout, await renderSvg(source));
  const tile = run(['render', '-', '--format', 'svg', '--page', '3']);
  assert.equal(tile.status, 0, tile.stderr);
  assert.equal(tile.stdout, (await renderPage(source, 3)).svg);
  const invalid = run(['render', '-', '--format', 'svg', '--page', '5']);
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /whole number from 1 through 4/);
});

test('MCP discovers physical page handling and returns automatic PNG tiles in SDK order', async () => {
  const capability = (await call('notations')).structuredContent.documentSets;
  assert.equal(capability.visualPages.grid, 'exportOptions.pages');
  const result = await call('render', { diagram: source, format: 'png', renderer: 'excalidraw' });
  assert.equal(result.isError, undefined);
  const pages = await renderPages(source, { renderer: 'excalidraw' });
  assert.deepEqual(result.structuredContent.model, parseText(source));
  assert.equal(result.structuredContent.pageCount, 4);
  assert.equal(result.structuredContent.outputCount, 4);
  for (const [index, tile] of pages.entries()) {
    assert.deepEqual(Buffer.from(result.content[index + 1].data, 'base64'), svgToPng(tile.svg));
    assert.deepEqual(result.structuredContent.outputs[index].page, tile.page);
  }
});

test('MCP collection output retains global ordinal and source-sheet tile metadata', async () => {
  const result = await call('render', { diagram: grouped, format: 'png', page: 5 });
  assert.equal(result.isError, undefined);
  assert.equal(result.structuredContent.model.type, 'document-set');
  assert.equal(result.structuredContent.totalOutputCount, 5);
  const [output] = result.structuredContent.outputs;
  assert.equal(output.artifact.fileName, 'dispatch-review_004.png');
  assert.equal(output.sourceDocument.sourcePage.number, 2);
  const [expected] = await renderDocuments(grouped, { format: 'png', page: 5 });
  assert.deepEqual(Buffer.from(result.content[1].data, 'base64'), svgToPng(expected.svg));
});

test('explicit whole mode suppresses PNG cropping and automatic grid output is bounded', async () => {
  const result = await call('render', { diagram: source, format: 'png', pages: 'whole' });
  assert.equal(result.isError, undefined);
  assert.equal(result.structuredContent.outputCount, 1);
  assert.deepEqual(Buffer.from(result.content[1].data, 'base64'), svgToPng(await renderSvg(source)));
  const large = await call('render', { diagram: source.replace('2x2','10x10'), format: 'png' });
  assert.equal(large.isError, true);
  assert.match(large.structuredContent.diagnostics[0].message, /100 exports, above maxExports 64/);
});
