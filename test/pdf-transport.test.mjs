import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { diagram, exportFormats, render, renderDocuments, renderPage, renderPdf, svgPdfViewport, svgToPdf, svgsToPdf } from '@inkstick/core';

const one = 'title Pickup receipt\nClerk -> Desk: Scan parcel';
const paged = one + '\nnewpage Collection confirmation\nDesk --> Clerk: Confirm pickup';
const named = '@startuml(id=inventory) stock\npage 2x1\nclass Parcel\n@enduml\n@startuml(id=receipt) records\n' + paged + '\n@enduml';
const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const mcp = fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url));
const call = (source, ...args) => spawnSync(process.execPath, [cli, 'render', '-', ...args], {
  input: source, maxBuffer: 4_000_000,
});
const client = new Client({ name: 'pdf-transport', version: '1.0.0' });
const tool = (name, args = {}) => client.callTool({ name: 'inkstick_' + name, arguments: args });
const live = (diagram, args = {}) => tool('render', { diagram, format: 'pdf', ...args });
const resources = result => result.content.filter(item => item.type === 'resource').map(item => item.resource);
const pageCount = pdf => Number(pdf.toString('latin1').match(/\/Count (\d+)/)?.[1]);

before(() => client.connect(new StdioClientTransport({ command: process.execPath, args: [mcp], stderr: 'pipe' })));
after(() => client.close());

test('SDK booklet follows mixed named document and physical page order', async () => {
  const images = await renderDocuments(named, { format: 'pdf' });
  const observed = await renderPdf(named);
  assert.equal(pageCount(observed), 4);
  assert.deepEqual(observed, await svgsToPdf(images.map(image => image.svg)));
  assert.deepEqual(images.map(page => page.artifact.fileName), ['stock.pdf', 'stock_001.pdf', 'records.pdf', 'records_001.pdf']);
  assert.equal(pageCount(await renderPdf(named, { pages: 'whole' })), 2);
});

test('bounded PDF requests accept builders and selected pages', async () => {
  const builder = diagram('class', { exportOptions: { dpi: 180 } }).class('Parcel');
  assert.deepEqual(await renderPdf(builder), await svgToPdf((await render(builder)).svg));
  await assert.rejects(renderPdf(named, { maxPages: 1 }), /above maxPages 1/);
  const [view] = await renderDocuments(named, { format: 'pdf', document: 'receipt', page: 2 });
  assert.deepEqual(await renderPdf(named, { document: 'receipt', page: 2, maxPages: 1 }), await svgToPdf(view.svg));
});

test('the CLI emits binary PDF bytes with inferred extension and exact print dimensions', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'inkstick-pdf-'));
  try {
    const drawn = await render('skinparam dpi 180\n' + one, { renderer: 'excalidraw' });
    const args = ['--renderer', 'excalidraw', '--scale', '2'];
    const expected = await svgToPdf(drawn.svg);
    const stdout = call('skinparam dpi 180\n' + one, '--format', 'pdf', ...args);
    assert.equal(stdout.status, 0, stdout.stderr.toString());
    assert.deepEqual(stdout.stdout, expected);
    const destination = join(folder, 'report.pdf');
    const file = call('skinparam dpi 180\n' + one, '-o', destination, ...args);
    assert.equal(file.status, 0, file.stderr.toString());
    assert.match(file.stderr.toString(), / pt → /);
    assert.deepEqual(await readFile(destination), expected);
  } finally { await rm(folder, { recursive: true, force: true }); }
});

test('CLI keeps selected and whole PDFs distinct and names multiple artifacts', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'inkstick-pdf-pages-'));
  try {
    const result = call(paged, '--format', 'pdf', '--page', '2');
    assert.equal(result.status, 0, result.stderr.toString());
    assert.deepEqual(result.stdout, await svgToPdf((await renderPage(paged, 2)).svg));
    assert.deepEqual(call(paged, '--format', 'pdf', '--pages', 'whole').stdout, await svgToPdf((await render(paged)).svg));
    const set = call(named, '--format', 'pdf', '--output-dir', folder);
    assert.equal(set.status, 0, set.stderr.toString());
    const images = await renderDocuments(named, { format: 'pdf' });
    assert.deepEqual((await readdir(folder)).sort(), images.map(image => image.artifact.fileName).sort());
    for (const image of images) assert.deepEqual(await readFile(join(folder, image.artifact.fileName)), await svgToPdf(image.svg));
  } finally { await rm(folder, { recursive: true, force: true }); }
});

test('MCP discovery and single output report PDF units, MIME and identical bytes', async () => {
  const discovery = (await tool('notations')).structuredContent.exports;
  assert.deepEqual(discovery.formats, exportFormats);
  assert.equal(discovery.pdf.vector, true);
  const renderer = 'excalidraw';
  const response = await live(one, { renderer, scale: 2 });
  assert.equal(response.isError ?? false, false);
  const [file] = resources(response);
  assert.equal(file.mimeType, 'application/pdf');
  assert.match(file.uri, /\.pdf$/);
  const image = await render(one, { renderer });
  const { width, height, units } = svgPdfViewport(image.svg);
  const receipt = response.structuredContent;
  assert.deepEqual([receipt.width, receipt.height, receipt.outputUnits, receipt.scale], [width, height, units, 1]);
  assert.deepEqual(Buffer.from(file.blob, 'base64'), await svgToPdf(image.svg));
});

test('MCP document selection retains each PDF filename and its passive source attachment', async () => {
  const selection = { document: 'receipt', page: 2, metadata: true };
  const response = await live(named, selection);
  assert.equal(response.isError ?? false, false);
  const [image] = await renderDocuments(named, { format: 'pdf', ...selection });
  const [output] = response.structuredContent.outputs;
  assert.deepEqual(output.artifact, image.artifact);
  assert.deepEqual(output.sourceDocument, image.sourceDocument);
  assert.equal(output.outputUnits, 'PDF points (1/72 inch)');
  const bytes = Buffer.from(resources(response)[0].blob, 'base64');
  assert.deepEqual(bytes, await svgToPdf(image.svg));
  assert.match(bytes.toString('latin1'), /inkstick-source-1\.json/);
});

test('automatic physical pages return separate MCP PDF resources', async () => {
  const response = await live('page 2x1\nclass Parcel');
  assert.equal(response.isError ?? false, false);
  assert.equal(response.structuredContent.pageCount, 2);
  assert.deepEqual(response.structuredContent.pages.map(row => row.page.number), [1, 2]);
  assert.deepEqual(resources(response).map(file => pageCount(Buffer.from(file.blob, 'base64'))), [1, 1]);
});

test('invalid syntax and ambiguous CLI stdout produce no PDF artifact', async () => {
  const reject = call(paged, '--format', 'pdf');
  assert.equal(reject.status, 1);
  assert.equal(reject.stdout.length, 0);
  assert.match(reject.stderr.toString(), /Multiple document outputs/);
  const response = await live('participant Desk\n[->]');
  assert.equal(response.isError, true);
  assert.equal(resources(response).length, 0);
  assert.equal(response.structuredContent.diagnostics[0].code, 'text-syntax');
});
