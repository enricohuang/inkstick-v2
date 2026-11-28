import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { renderText, renderTextDocuments, renderTextPage, textExportFormats, terminalWidth } from '@inkstick/core';

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const mcp = fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url));
const client = new Client({ name: 'terminal-transport', version: '1.0.0' });
const call = (name, args = {}) => client.callTool({ name: 'inkstick_' + name, arguments: args });
const renderMcp = args => call('render', args);
const run = (source, ...args) => spawnSync(process.execPath,
  [cli, 'render', '-', ...args], { input: source, encoding: 'utf8', maxBuffer: 3_000_000 });
const read = file => readFile(file, 'utf8');
const source = 'participant "貨物" as Cargo\nCargo -> Desk: Scan parcel\nDesk --> Cargo: Send label';
const logical = 'title Part %page% of %lastpage%\nCrew -> Desk: Load parcel\nnewpage Loaded %page%\nDesk --> Crew: Verify receipt';
const packet = '@startuml(id=layout) stock\nclass Parcel\n@enduml\n@startuml(id=handoff) trace\n' + logical + '\n@enduml';
const resources = output => output.content.filter(item => item.type === 'resource').map(item => item.resource);

before(() => client.connect(new StdioClientTransport({ command: process.execPath, args: [mcp], stderr: 'pipe' })));
after(() => client.close());

test('CLI stdout text and extension-inferred files match both SDK formats', async () => {
  const path = await mkdtemp(join(tmpdir(), 'inkstick-terminal-cli-'));
  try {
    for (const format of textExportFormats) {
      const wanted = await renderText(source, { format });
      assert.equal(execFileSync(process.execPath, [cli, 'render', '-', '--format', format],
        { input: source, encoding: 'utf8', stdio: ['pipe','pipe','pipe'] }), wanted.text);
      const target = join(path, 'review.' + format);
      const result = run(source, '-o', target);
      assert.equal(result.status, 0, result.stderr);
      assert.equal(await read(target), wanted.text);
      assert.match(result.stderr, / cells → /);
    }
  } finally {
    await rm(path, { recursive: true, force: true });
  }
});

test('CLI auto paging calls for a file path; selected and whole views can use stdout', async () => {
  const denied = run(logical, '--format', 'utxt');
  assert.equal(denied.status, 1);
  assert.match(denied.stderr, /Multiple text pages.*--page/);
  const page = run(logical, '--format', 'utxt', '--page', '2');
  assert.equal(page.status, 0, page.stderr);
  assert.equal(page.stdout, (await renderTextPage(logical, 2)).text);
  const whole = run(logical, '--format', 'utxt', '--pages', 'whole');
  assert.equal(whole.status, 0, whole.stderr);
  assert.equal(whole.stdout, (await renderText(logical)).text);
});

test('CLI creates named sets and keeps explicit custom suffixes for single interactions', async () => {
  const path = await mkdtemp(join(tmpdir(), 'inkstick-terminal-set-'));
  try {
    const output = join(path, 'set');
    const reply = run(packet, '--format', 'atxt', '--output-dir', output);
    assert.equal(reply.status, 0, reply.stderr);
    const expected = await renderTextDocuments(packet, { format: 'atxt' });
    assert.deepEqual((await readdir(output)).sort(), expected.map(out => out.artifact.fileName).sort());
    for (const row of expected) assert.equal(await read(join(output, row.artifact.fileName)), row.text);
    const custom = run(logical, '--format', 'utxt', '-o', join(path, 'receipt.txt'));
    assert.equal(custom.status, 0, custom.stderr);
    assert.equal(await read(join(path, 'receipt.txt')), (await renderTextPage(logical, 1)).text);
    assert.equal(await read(join(path, 'receipt_001.txt')), (await renderTextPage(logical, 2)).text);
  } finally {
    await rm(path, { recursive: true, force: true });
  }
});

test('CLI preserves located input failures and leaves stdout empty', () => {
  const out = run('uml 99.0\nCrew -> Desk: Open', '--format', 'utxt');
  assert.equal(out.status, 1);
  assert.equal(out.stdout, '');
  assert.match(out.stderr, /<stdin>:1:5/);
});

test('MCP discovers terminal families and emits matching UTF-8 resources with cell dimensions', async () => {
  const formats = (await call('notations')).structuredContent.exports.text;
  assert.deepEqual(formats.formats, textExportFormats);
  assert.deepEqual([formats.maxOutputs, formats.maxOutputBytes], [64, 16_000_000]);
  assert.equal(formats.families.length, 15);
  const response = await renderMcp({ diagram: source, format: 'utxt' });
  const [resource] = resources(response);
  const expected = await renderText(source);
  assert.equal(response.isError ?? false, false);
  assert.equal(resource.mimeType, 'text/plain; charset=utf-8');
  assert.equal(resource.text, expected.text);
  assert.match(resource.uri, /\/output-1\.utxt$/);
  assert.equal(response.structuredContent.outputUnits, 'terminal cells');
  assert.equal(response.structuredContent.width, Math.max(...resource.text.trimEnd().split('\n').map(terminalWidth)));
  assert.deepEqual(response.structuredContent.model, expected.model);
});

test('MCP names multi-document artifacts and preserves selected page metadata', async () => {
  const options = { format: 'atxt', document: 'handoff', page: 2 };
  const response = await renderMcp({ diagram: packet, ...options });
  const [expected] = await renderTextDocuments(packet, options);
  const [output] = response.structuredContent.outputs;
  assert.deepEqual(output.artifact, expected.artifact);
  assert.deepEqual(output.page, expected.page);
  assert.deepEqual(output.sourceDocument, expected.sourceDocument);
  assert.equal(resources(response)[0].text, expected.text);
  assert.equal(response.structuredContent.totalOutputCount, 2);
});

test('MCP expands passive supplied modules and retains preprocessing log receipts', async () => {
  const input = '!include names.ink\n!log Carrier loaded\nCrew -> Desk: At intake';
  const modules = { 'names.ink': 'participant "貨物" as Crew\nparticipant Desk' };
  const response = await renderMcp({ diagram: input, format: 'utxt', preprocess: { modules } });
  assert.match(resources(response)[0].text, /貨物/);
  assert.match(resources(response)[0].text, /At intake/);
  assert.equal(response.structuredContent.logs[0].text, 'Carrier loaded');
});

test('MCP applies the collecting limit before producing any text resources', async () => {
  const response = await renderMcp({ diagram: 'page 65x1\nclass Parcel', format: 'atxt', pages: 'all' });
  assert.equal(response.isError, true);
  assert.match(response.structuredContent.diagnostics[0].message, /65 outputs, above maxExports 64/);
  assert.deepEqual(resources(response), []);
});

test('MCP preserves located validation failures with no terminal resources', async () => {
  const response = await renderMcp({ diagram: 'uml 99.0\nCrew -> Desk: Open', format: 'utxt' });
  assert.equal(response.isError, true);
  assert.equal(response.structuredContent.diagnostics[0].location.line, 1);
  assert.deepEqual(resources(response), []);
});
