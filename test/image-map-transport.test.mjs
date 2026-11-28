import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { exportFormats, renderDocuments, renderImageMap, renderPage, svgToImageMap, svgToPng } from '@inkstick/core';

const single = 'Clerk -> Desk: [[#arrive Open guide]]';
const paged = single + '\nnewpage Handoff\nDesk --> Clerk: [[#leave Close guide]]';
const packets = '@startuml(id=inventory) stock\npage 2x1\nclass Parcel\n@enduml\n@startuml(id=handoff) route\n' + paged + '\n@enduml';
const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const mcp = fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url));
const run = (source, ...args) => spawnSync(process.execPath, [cli, 'render', '-', ...args], {
  input: source, encoding: 'utf8', maxBuffer: 4_000_000,
});
const client = new Client({ name: 'image-map-exports', version: '1.0.0' });
const call = (name, args = {}) => client.callTool({ name: 'inkstick_' + name, arguments: args });
const callMap = (diagram, args = {}) => call('render', { diagram, format: 'map', ...args });
const resources = result => result.content.filter(item => item.type === 'resource').map(item => item.resource);
const markup = resource => Buffer.from(resource.blob, 'base64').toString('utf8');

before(() => client.connect(new StdioClientTransport({ command: process.execPath, args: [mcp], stderr: 'pipe' })));
after(() => client.close());

test('maps plan the same named document and page artifacts as PNG', async () => {
  assert.ok(exportFormats.includes('map'));
  const maps = await renderDocuments(packets, { format: 'map' });
  const pngs = await renderDocuments(packets, { format: 'png' });
  assert.equal(maps.length, 4);
  assert.deepEqual(maps.map(row => row.artifact.fileName.replace(/\.map$/, '.png')), pngs.map(row => row.artifact.fileName));
  for (let index = 0; index < maps.length; index++) {
    const map = svgToImageMap(maps[index].svg);
    const png = svgToPng(pngs[index].svg);
    assert.deepEqual([map.width, map.height], [png.readUInt32BE(16), png.readUInt32BE(20)]);
  }
});

test('CLI stdin maps and inferred filenames use the selected renderer and pixel scale', async () => {
  const scratch = await mkdtemp(join(tmpdir(), 'inkstick-map-cli-'));
  try {
    const renderer = 'excalidraw';
    const expected = await renderImageMap(single, { renderer, scale: 2 });
    const args = ['--renderer', renderer, '--scale', '2'];
    const reply = run(single, '--format', 'map', ...args);
    assert.equal(reply.status, 0, reply.stderr);
    assert.equal(reply.stdout, expected.map);
    const file = join(scratch, 'pickup.map');
    const inferred = run(single, '-o', file, ...args);
    assert.equal(inferred.status, 0, inferred.stderr);
    assert.equal(await readFile(file, 'utf8'), expected.map);
  } finally { await rm(scratch, { recursive: true, force: true }); }
});

test('CLI selects a logical map page or writes the named map collection', async () => {
  const scratch = await mkdtemp(join(tmpdir(), 'inkstick-map-pages-'));
  try {
    const noPath = run(paged, '--format', 'map');
    assert.equal(noPath.status, 1);
    assert.match(noPath.stderr, /Multiple document outputs.*--page/);
    const reply = run(paged, '--format', 'map', '--page', '2');
    assert.equal(reply.status, 0, reply.stderr);
    const want = svgToImageMap((await renderPage(paged, 2)).svg);
    assert.equal(reply.stdout, want.map);
    assert.match(reply.stdout, /href="#leave"/);
    assert.doesNotMatch(reply.stdout, /href="#arrive"/);
    const target = join(scratch, 'maps');
    const set = run(packets, '--format', 'map', '--output-dir', target);
    assert.equal(set.status, 0, set.stderr);
    const maps = await renderDocuments(packets, { format: 'map' });
    assert.deepEqual((await readdir(target)).sort(), maps.map(row => row.artifact.fileName).sort());
    for (const row of maps) assert.equal(await readFile(join(target, row.artifact.fileName), 'utf8'), svgToImageMap(row.svg).map);
  } finally { await rm(scratch, { recursive: true, force: true }); }
});

test('MCP advertises map output and returns the same HTML and measured metadata as the SDK', async () => {
  const discovery = await call('notations');
  assert.ok(discovery.structuredContent.exports.formats.includes('map'));
  for (const renderer of ['inkstick', 'excalidraw']) {
    const scale = 1.25;
    const response = await callMap(single, { renderer, scale });
    assert.equal(response.isError ?? false, false);
    const [resource] = resources(response);
    const { width, height, name, areas, map } = await renderImageMap(single, { renderer, scale });
    assert.equal(resource.mimeType, 'text/html');
    assert.match(resource.uri, /\/diagram\.map$/);
    assert.equal(markup(resource), map);
    const result = response.structuredContent;
    assert.deepEqual([result.width, result.height, result.scale], [width, height, scale]);
    assert.deepEqual(result.imageMap, { width, height, name, areas });
  }
});

test('MCP retains the selected page coordinates for logical and physical map outputs', async () => {
  const response = await callMap(paged, { page: 2 });
  assert.equal(response.isError ?? false, false);
  const expected = svgToImageMap((await renderPage(paged, 2)).svg);
  assert.equal(markup(resources(response)[0]), expected.map);
  assert.deepEqual(response.structuredContent.pages.map(row => row.page.number), [2]);
  assert.equal(response.structuredContent.pageCount, 2);
  assert.equal(response.structuredContent.page.number, 2);
  const physical = await callMap('page 2x1\nclass Parcel');
  assert.deepEqual(physical.structuredContent.outputs.map(row => row.page.number), [1, 2]);
  assert.equal(resources(physical).length, 2);
});

test('MCP named maps preserve the selected source document and paired artifact name', async () => {
  const selected = { document: 'handoff', page: 2 };
  const response = await callMap(packets, selected);
  assert.equal(response.isError ?? false, false);
  const [wanted] = await renderDocuments(packets, { format: 'map', ...selected });
  const [output] = response.structuredContent.outputs;
  assert.deepEqual(response.structuredContent.documentCount, 2);
  assert.deepEqual(output.artifact, wanted.artifact);
  assert.deepEqual(output.sourceDocument, wanted.sourceDocument);
  assert.equal(markup(resources(response)[0]), svgToImageMap(wanted.svg).map);
});

test('empty maps remain valid artifacts and both transports refuse invalid input', async () => {
  const empty = await callMap('class Parcel');
  assert.equal(empty.isError ?? false, false);
  assert.deepEqual(empty.structuredContent.imageMap.areas, []);
  assert.equal(markup(resources(empty)[0]), '');
  const response = await callMap('participant Desk\n[->]');
  assert.equal(response.isError, true);
  assert.equal(response.structuredContent.diagnostics[0].code, 'text-syntax');
  const reply = run(single, '--format', 'map', '--scale', '0');
  assert.equal(reply.status, 1);
  assert.equal(reply.stdout, '');
  assert.match(reply.stderr, /scale must be greater/);
});
