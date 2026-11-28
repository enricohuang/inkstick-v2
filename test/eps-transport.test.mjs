import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { diagram, exportFormats, iterateEpsDocuments, render, renderEps, renderPage, svgEpsViewport, svgToEps } from '@inkstick/core';

const source = 'Clerk -> Desk: Bring the parcel';
const pages = source + '\nnewpage Receipt\nDesk --> Clerk: Confirm the parcel';
const named = '@startuml(id=inventory) stock\npage 2x1\nclass Parcel\n@enduml\n@startuml(id=handoff) route\n' + pages + '\n@enduml';
const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const mcp = fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url));
const run = (diagram, ...args) => spawnSync(process.execPath, [cli, 'render', '-', ...args], {
  input: diagram, encoding: 'utf8', maxBuffer: 8_000_000,
});
const client = new Client({ name: 'eps-test-consumer', version: '1.0.0' });
const call = (tool, args = {}) => client.callTool({ name: 'inkstick_' + tool, arguments: args });
const resource = result => result.content.find(item => item.type === 'resource').resource;
const data = result => Buffer.from(resource(result).blob, 'base64').toString('utf8');

before(() => client.connect(new StdioClientTransport({ command: process.execPath, args: [mcp], stderr: 'pipe' })));
after(() => client.close());

test('the SDK plans names and physical pages for both EPS modes', async () => {
  for (const [text, format] of [['outlines', 'eps'], ['selectable', 'eps:text']]) {
    assert.ok(exportFormats.includes(format));
    const outputs = await renderEps(named, { text });
    assert.deepEqual(outputs.map(result => result.artifact.fileName), ['stock.eps', 'stock_001.eps', 'route.eps', 'route_001.eps']);
    assert.ok(outputs.every(result => result.artifact.format === format && result.units === 'PostScript points (1/72 inch)'));
    assert.equal(outputs[2].sourceDocument.id, 'document-2');
    assert.match(outputs[2].eps, new RegExp(`% Inkstick-Text: ${text}`));
    assert.equal((await renderEps(named, { text, pages: 'whole' })).length, 2);
  }
});

test('bounded SDK SVG carriers accept builders and stream the same selected artifact', async () => {
  const builder = diagram('class', { exportOptions: { dpi: 144 } }).class('Parcel');
  const [printed] = await renderEps(builder, { text: 'selectable' });
  const original = await render(builder);
  assert.equal(printed.eps, svgToEps(original.svg, { text: 'selectable' }));
  assert.equal(printed.width, original.width / 2);
  await assert.rejects(renderEps(named, { maxExports: 1 }), /above maxExports 1/);
  const options = { document: 'handoff', page: 2, text: 'selectable', maxExports: 1 };
  const [selected] = await renderEps(named, options);
  const files = [];
  for await (const item of iterateEpsDocuments(named, options)) files.push(item);
  assert.deepEqual(files, [selected]);
  assert.equal(selected.artifact.fileName, 'route_001.eps');
});

test('CLI uses .eps for inferred and selectable outputs and keeps authored DPI', async () => {
  const scratch = await mkdtemp(join(tmpdir(), 'inkstick-eps-export-'));
  try {
    const authored = 'skinparam dpi 144\n' + source;
    const target = join(scratch, 'handoff.eps');
    const inferred = run(authored, '-o', target, '--scale', '2');
    assert.equal(inferred.status, 0, inferred.stderr);
    const image = await render(authored);
    assert.equal(await readFile(target, 'utf8'), svgToEps(image.svg));
    const input = join(scratch, 'handoff-card.ink');
    await writeFile(input, authored);
    const result = spawnSync(process.execPath, [cli, 'render', input, '--format', 'eps:text'], { encoding: 'utf8' });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(await readFile(join(scratch, 'handoff-card.eps'), 'utf8'), svgToEps(image.svg, { text: 'selectable' }));
    assert.ok(!(await readdir(scratch)).some(path => path.endsWith('eps:text')));
  } finally { await rm(scratch, { recursive: true, force: true }); }
});

test('CLI renders selected logical pages and named collections', async () => {
  const expected = await renderPage(pages, 2, { renderer: 'excalidraw' });
  const reply = run(pages, '--renderer', 'excalidraw', '--format', 'eps:text', '--page', '2');
  assert.equal(reply.status, 0, reply.stderr);
  assert.equal(reply.stdout, svgToEps(expected.svg, { text: 'selectable' }));
  const scratch = await mkdtemp(join(tmpdir(), 'inkstick-eps-collection-'));
  try {
    const result = run(named, '--format', 'eps:text', '--output-dir', scratch);
    assert.equal(result.status, 0, result.stderr);
    const files = await renderEps(named, { text: 'selectable' });
    assert.deepEqual((await readdir(scratch)).sort(), files.map(file => file.artifact.fileName).sort());
    for (const file of files) assert.equal(await readFile(join(scratch, file.artifact.fileName), 'utf8'), file.eps);
  } finally { await rm(scratch, { recursive: true, force: true }); }
});

test('live MCP discovery and single EPS resources retain format and print units', async () => {
  const info = (await call('notations')).structuredContent.exports;
  assert.deepEqual(info.formats, exportFormats);
  assert.deepEqual(info.eps.textModes, ['outlines', 'selectable']);
  const image = await render(source, { renderer: 'excalidraw' });
  const { width, height, units } = svgEpsViewport(image.svg);
  for (const [format, text] of [['eps', 'outlines'], ['eps:text', 'selectable']]) {
    const reply = await call('render', { diagram: source, format, renderer: 'excalidraw', scale: 2 });
    assert.equal(reply.isError ?? false, false);
    assert.equal(resource(reply).mimeType, 'application/postscript');
    assert.match(resource(reply).uri, /\.eps$/);
    const metadata = reply.structuredContent;
    assert.deepEqual([metadata.width, metadata.height, metadata.outputUnits, metadata.scale], [width, height, units, 1]);
    assert.equal(data(reply), svgToEps(image.svg, { text }));
  }
});

test('MCP selected named output includes standard filenames and exact artifact bytes', async () => {
  const options = { document: 'handoff', page: 2 };
  const reply = await call('render', { diagram: named, format: 'eps:text', ...options });
  assert.equal(reply.isError ?? false, false);
  const [selected] = await renderEps(named, { ...options, text: 'selectable' });
  const [receipt] = reply.structuredContent.outputs;
  assert.deepEqual(receipt.artifact, selected.artifact);
  assert.deepEqual(receipt.sourceDocument, selected.sourceDocument);
  assert.equal(receipt.outputUnits, selected.units);
  assert.equal(data(reply), selected.eps);
});

test('selection and syntax failures produce no EPS artifacts', async () => {
  const result = run(pages, '--format', 'eps');
  assert.equal(result.status, 1);
  assert.equal(result.stdout, '');
  assert.match(result.stderr, /Multiple document outputs/);
  const reply = await call('render', { diagram: 'participant Desk\n[->]', format: 'eps' });
  assert.equal(reply.isError, true);
  assert.equal(reply.structuredContent.diagnostics[0].code, 'text-syntax');
});
