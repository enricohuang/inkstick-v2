import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readdir, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test, { before, after } from 'node:test';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import {
  exportXmiDocuments, parseDocumentSet, parseText, planDocumentExports, renderDocuments,
  renderPage, renderSvg, svgToPng,
} from '@inkstick/core';

const source = await readFile(new URL('../examples/sequence-page-breaks.ink', import.meta.url), 'utf8');
const collection = await readFile(new URL('../examples/sequence-page-collection.ink', import.meta.url), 'utf8');
const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const run = (args, input = source) => spawnSync(process.execPath, [cli, ...args], { input, encoding: 'utf8' });
const client = new Client({ name: 'sequence-pages-transport', version: '1.0.0' });
before(() => client.connect(new StdioClientTransport({
  command: process.execPath, args: [fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url))], stderr: 'pipe',
})));
after(() => client.close());
const call = args => client.callTool({ name: 'inkstick_render', arguments: args });
const plan = (input, options) => Array.from(planDocumentExports(input, options).descriptors());

test('one Sequence document plans two logical artifacts followed by its independent neighbor', async () => {
  const model = parseDocumentSet(collection);
  assert.equal(model.documents.length, 2);
  assert.deepEqual(plan(model).map(({ artifact, sourceDocument, page }) => [
    artifact.fileName, sourceDocument.id, sourceDocument.number, page,
  ]), [
    ['pickup.svg','document-1',1,1], ['pickup_001.svg','document-1',1,2], ['records.svg','document-2',2,undefined],
  ]);
  const [selected] = await renderDocuments(model, { page: 2 });
  assert.equal(selected.artifact.count, 3);
  assert.equal(selected.page.logical.title, 'Collect package');
  assert.equal(selected.sourceDocument.sourceId, 'interaction');
});

test('a canonical grid composes with Sequence logical pages in the planner', async () => {
  const model = parseText(source);
  model.exportOptions = { pages: { columns: 2, rows: 3 } };
  const options = { page: 8, renderer: 'excalidraw' };
  const [descriptor] = plan(model, options);
  assert.equal(descriptor.artifact.count, 12);
  assert.equal(descriptor.page, 8);
  const [collectionTile] = await renderDocuments(model, options);
  assert.equal(collectionTile.page.logical.number, 2);
  assert.equal(collectionTile.svg, (await renderPage(model, 8, options)).svg);
});

test('CLI automatically emits SVG pages and explicit whole mode preserves the complete interaction', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'inkstick-sequence-pages-'));
  const emitted = run(['render','-','--format','svg','--output-dir',dir]);
  assert.equal(emitted.status, 0, emitted.stderr);
  assert.deepEqual((await readdir(dir)).sort(), ['diagram.svg','diagram_001.svg']);
  assert.equal(await readFile(join(dir,'diagram_001.svg'),'utf8'), (await renderPage(source,2)).svg);
  const selected = run(['render','-','--format','svg','--page','2']);
  assert.equal(selected.status,0,selected.stderr);
  assert.equal(selected.stdout,(await renderPage(source,2)).svg);
  const whole = run(['render','-','--format','svg','--pages','whole']);
  assert.equal(whole.status,0,whole.stderr);
  assert.equal(whole.stdout,await renderSvg(source));
});

test('MCP emits the same two PNG views, one canonical Sequence and a stable logical page report', async () => {
  const result = await call({ diagram: source, format: 'png', renderer: 'excalidraw' });
  assert.equal(result.isError, undefined);
  const report = result.structuredContent;
  assert.deepEqual(report.model, parseText(source));
  assert.equal(report.outputCount, 2);
  assert.equal(report.pageExports.logicalCount, 2);
  const tiles = await renderDocuments(source, { format:'png', renderer:'excalidraw' });
  for (const [index, tile] of tiles.entries()) {
    assert.deepEqual(report.outputs[index].page, tile.page);
    assert.deepEqual(Buffer.from(result.content[index+1].data, 'base64'), svgToPng(tile.svg));
  }
});

test('MCP publishes selected named SVG pages and rejects an invalid flat index', async () => {
  const result = await call({ diagram: collection, format:'svg', document:'interaction', page:2 });
  assert.equal(result.isError, undefined);
  const [chosen] = await renderDocuments(collection, { document:'interaction', page:2 });
  assert.equal(result.structuredContent.outputs[0].artifact.fileName,'pickup_001.svg');
  assert.equal(result.structuredContent.outputs[0].page.logical.title,'Collect package');
  assert.equal(Buffer.from(result.content[1].resource.blob,'base64').toString(),chosen.svg);
  const invalid = await call({ diagram: collection, format:'svg', document:'interaction', page:3 });
  assert.equal(invalid.isError, true);
  assert.match(invalid.structuredContent.diagnostics[0].message,/through 2/);
});

test('drawing XMI keeps all Sequence messages in one semantic artifact', async () => {
  const rows = await exportXmiDocuments(collection);
  assert.deepEqual(rows.map(row=>row.artifact.fileName),['pickup.xmi','records.xmi']);
  assert.equal(rows[0].messageCount,2);
  assert.equal(rows[0].model.events.filter(row=>row.type==='page-break').length,1);
  assert.deepEqual(plan(collection,{format:'svg',pages:'whole'}).map(row=>row.artifact.fileName),['pickup.svg','records.svg']);
});
