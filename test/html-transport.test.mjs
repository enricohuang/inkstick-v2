import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { diagram, exportFormats, exportHtmlDocuments, iterateHtmlDocuments, planDocumentExports } from '@inkstick/core';

const source = await readFile(new URL('../examples/class-catalog-packet.ink', import.meta.url), 'utf8');
const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const mcp = fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url));
const mixed = source + '\n@startuml(id=delivery) route\nClerk -> Desk: Handoff\n@enduml';
const run = (input, ...args) => spawnSync(process.execPath, [cli, 'render', '-', ...args], {
  input, encoding: 'utf8', maxBuffer: 8_000_000,
});
const client = new Client({ name: 'class-catalog-test', version: '1.0.0' });
const call = (name, args = {}) => client.callTool({ name: 'inkstick_' + name, arguments: args });
const resources = result => result.content.filter(item => item.type === 'resource').map(item => item.resource);

before(() => client.connect(new StdioClientTransport({ command: process.execPath, args: [mcp], stderr: 'pipe' })));
after(() => client.close());

test('Named SDK catalogs share the planner and ignore the visual grid', async () => {
  const expected = ['guides/dispatch/index.html', 'guides/dispatch_001/index.html'];
  const planned = planDocumentExports(source, { format: 'html' });
  assert.equal(planned.count, 2);
  const catalogs = await exportHtmlDocuments(source, { overview: false });
  assert.deepEqual(catalogs.map(row => row.artifact.fileName), expected);
  const streamed = [];
  for await (const result of iterateHtmlDocuments(source, { overview: false })) streamed.push(result);
  assert.deepEqual(streamed, catalogs);
  assert.ok(catalogs.every(row => row.files.some(file => file.fileName === row.artifact.fileName)));
  assert.ok(catalogs.every(row => row.files.some(file => file.fileName.endsWith('/NOTICE.txt'))));
  assert.ok(catalogs.every(row => row.files.filter(file => file.mimeType === 'text/html').every(file => !file.text.includes('<svg'))));
});

test('Catalog selection, collisions and one-document output preserve names', async () => {
  const selected = await exportHtmlDocuments(source, { document: 'storage', metadata: true, overview: false });
  assert.equal(selected.length, 1);
  assert.equal(selected[0].sourceDocument.sourceId, 'storage');
  assert.equal(selected[0].artifact.fileName, 'guides/dispatch/index.html');
  assert.ok(selected[0].files.some(file => file.fileName === 'guides/dispatch/classifier-Bin.html'));
  const [second] = await exportHtmlDocuments(source, { page: 2, overview: false, maxExports: 1 });
  assert.equal(second.artifact.number, 2);
  assert.equal(second.artifact.fileName, 'guides/dispatch_001/index.html');
  const overwritten = await exportHtmlDocuments(source, { collisions: 'overwrite', overview: false });
  assert.equal(overwritten[0].artifact.fileName, overwritten[1].artifact.fileName);
  await assert.rejects(exportHtmlDocuments(source, { collisions: 'error' }), /requested more than once/);
});

test('Whole catalog budgets and unsupported families are preflighted', async () => {
  const stream = iterateHtmlDocuments(mixed, { overview: false });
  await assert.rejects(stream.next(), error => {
    const diagnostic = error.diagnostics.at(-1);
    return diagnostic.code === 'html-family' && diagnostic.location.line === source.split('\n').length + 2
      && diagnostic.sourceLine === 'Clerk -> Desk: Handoff';
  });
  await assert.rejects(exportHtmlDocuments(source, { pages: 'all' }), /visual grids do not split/);
  await assert.rejects(exportHtmlDocuments(source, { maxExports: 1 }), /above maxExports/);
  await assert.rejects(exportHtmlDocuments(source, { maxTotalBytes: 100, overview: false }), /limited to 100/);
  const [builder] = await exportHtmlDocuments(diagram('class').class('Counter'), { overview: false });
  assert.equal(builder.classifierCount, 1);
});

test('CLI infers a catalog directory from .html and writes exact SDK content', async () => {
  const scratch = await mkdtemp(join(tmpdir(), 'inkstick-catalog-cli.'));
  try {
    const input = 'class Cabinet\nclass Drawer\nCabinet *-- Drawer';
    const output = join(scratch, 'furniture.html');
    const result = run(input, '-o', output, '--html-no-overview', '--metadata');
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(await readdir(scratch), ['furniture']);
    const [expected] = await exportHtmlDocuments(input, {
      baseName: 'furniture', overrideNames: true, metadata: true, overview: false,
    });
    for (const row of expected.files) assert.equal(await readFile(join(scratch, row.fileName), 'utf8'), row.text);
    const index = await readFile(join(scratch, 'furniture', 'index.html'), 'utf8');
    assert.match(index, /inkstick-source/);
    assert.doesNotMatch(index, /<svg/);
  } finally { await rm(scratch, { recursive: true, force: true }); }
});

test('CLI exports named catalogs with local page links and stable collision numbering', async () => {
  const scratch = await mkdtemp(join(tmpdir(), 'inkstick-catalog-packet.'));
  try {
    const result = run(source, '--format', 'html', '--output-dir', scratch, '--html-no-overview');
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual((await readdir(join(scratch, 'guides'))).sort(), ['dispatch', 'dispatch_001']);
    assert.match(await readFile(join(scratch, 'guides/dispatch_001/index.html'), 'utf8'), /href="classifier-Storage\.html"/);
  } finally { await rm(scratch, { recursive: true, force: true }); }
});

test('CLI rejects a mixed-family batch before writing files and requires a target for stdin', async () => {
  const scratch = await mkdtemp(join(tmpdir(), 'inkstick-catalog-reject.'));
  try {
    const mixedResult = run(mixed, '--format', 'html', '--output-dir', scratch);
    assert.equal(mixedResult.status, 1);
    assert.match(mixedResult.stderr, /requires a class diagram/);
    assert.deepEqual(await readdir(scratch), []);
    const missing = run('class Handoff', '--format', 'html');
    assert.equal(missing.status, 1);
    assert.match(missing.stderr, /need -o PATH or --output-dir PATH/);
  } finally { await rm(scratch, { recursive: true, force: true }); }
});

test('Live MCP lists HTML and returns exact SDK files as linked text resources', async () => {
  assert.ok(exportFormats.includes('html'));
  const discovery = (await call('notations')).structuredContent;
  assert.deepEqual(discovery.exports.html.families, ['class']);
  const expected = await exportHtmlDocuments(source, { overview: false, metadata: true });
  const response = await call('render', { diagram: source, format: 'html', htmlOverview: false, metadata: true });
  assert.equal(response.isError ?? false, false, JSON.stringify(response.structuredContent));
  const { outputCount, fileCount, model, outputs } = response.structuredContent;
  assert.equal(model.type, 'document-set');
  assert.equal(outputCount, expected.length);
  assert.equal(fileCount, expected.flatMap(row => row.files).length);
  assert.deepEqual(outputs.map(row => row.artifact), expected.map(row => row.artifact));
  assert.ok(outputs.every(row => row.files.every(file => file.text === undefined)));
  const rendered = resources(response);
  for (const [index, file] of expected.flatMap(row => row.files).entries()) {
    const received = rendered[index];
    assert.equal(received.mimeType, file.mimeType);
    assert.equal(received.text, file.text);
    assert.ok(received.uri.endsWith('/' + file.fileName));
  }
});

test('Live MCP exposes actionable catalog selection and family refusals', async () => {
  const response = await call('render', { diagram: source, format: 'html', document: 'storage', htmlOverview: false });
  assert.equal(response.isError ?? false, false);
  assert.equal(response.structuredContent.outputs[0].sourceDocument.sourceId, 'storage');
  const nonClass = await call('render', { diagram: 'Desk -> Locker: Hand off', format: 'html' });
  assert.equal(nonClass.isError, true);
  assert.equal(nonClass.structuredContent.diagnostics.at(-1).code, 'html-family');
  assert.equal(nonClass.structuredContent.diagnostics.at(-1).location.line, 1);
  const visual = await call('render', { diagram: source, format: 'html', pages: 'all' });
  assert.equal(visual.isError, true);
  assert.match(visual.structuredContent.diagnostics.at(-1).message, /visual grids do not split/);
});
