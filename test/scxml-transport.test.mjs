import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test, { after, before } from 'node:test';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { exportScxml, scxmlProfiles } from '@inkstick/core';

const path = name => fileURLToPath(new URL('../dist/' + name, import.meta.url));
const chart = JSON.parse(await readFile(new URL('../examples/statechart.json', import.meta.url), 'utf8'));
const text = await readFile(new URL('../examples/state.ink', import.meta.url), 'utf8');
const cli = (args, input) => spawnSync(process.execPath, [path('cli.js'), ...args], {
  input, encoding: 'utf8', maxBuffer: 20_000_000,
});
const client = new Client({ name: 'statechart-transport-check', version: '1.0.0' });
before(() => client.connect(new StdioClientTransport({ command: process.execPath, args: [path('mcp-cli.js')], stderr: 'pipe' })));
after(() => client.close());
const call = arguments_ => client.callTool({ name: 'inkstick_render', arguments: arguments_ });

test('CLI and live MCP publish the same event-only SCXML bytes as the SDK', async () => {
  const sdk = exportScxml(chart, { profile: 'statechart' });
  const direct = cli(['render', '-', '--format', 'scxml', '--scxml-profile', 'statechart'], JSON.stringify(chart));
  assert.equal(direct.status, 0, direct.stderr);
  assert.equal(direct.stdout, sdk.xml);
  const reply = await call({ diagram: chart, format: 'scxml', scxmlProfile: 'statechart', renderer: 'excalidraw' });
  assert.equal(reply.isError, undefined);
  assert.equal(reply.structuredContent.outputs[0].artifact.fileName, 'diagram.scxml');
  assert.equal(reply.content[1].resource.mimeType, 'application/scxml+xml');
  assert.equal(reply.content[1].resource.text, sdk.xml);
});

test('the diagram profile exposes passive diagnostics and optional metadata through both transports', async () => {
  const sdk = exportScxml(text, { metadata: true });
  const local = cli(['render', '-', '--format', 'scxml', '--metadata', '--json'], text);
  assert.equal(local.status, 0, local.stderr);
  assert.equal(local.stdout, sdk.xml);
  assert.deepEqual(JSON.parse(local.stderr).diagnostics.map(row => row.code), sdk.diagnostics.map(row => row.code));
  const reply = await call({ diagram: text, format: 'scxml', metadata: true });
  assert.equal(reply.content[1].resource.text, sdk.xml);
  assert.deepEqual(reply.structuredContent.diagnostics, sdk.diagnostics);
});

test('both transports refuse opaque statechart expressions before publication', async () => {
  const scratch = await mkdtemp(join(tmpdir(), 'inkstick-scxml-'));
  try {
    const file = join(scratch, 'locker.scxml');
    await writeFile(file, 'retain');
    const local = cli(['render', '-', '-o', file, '--scxml-profile', 'statechart', '--json'], text);
    assert.equal(local.status, 1, local.stderr);
    assert.equal(local.stdout, '');
    assert.equal(await readFile(file, 'utf8'), 'retain');
    const located = JSON.parse(local.stderr).diagnostics.find(row => row.code === 'scxml-expression');
    assert.equal(located.location.file, '<stdin>');
    assert.equal(located.location.line, 6);
    const reply = await call({ diagram: text, format: 'scxml', scxmlProfile: 'statechart' });
    assert.equal(reply.isError, true);
    assert.ok(reply.structuredContent.diagnostics.some(row => row.code === 'scxml-expression'));
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
});

test('stdio discovery reports both SCXML profiles and the shipped State guide', async () => {
  const reply = await client.callTool({ name: 'inkstick_notations', arguments: {} });
  const capability = reply.structuredContent.exports;
  assert.ok(capability.formats.includes('scxml'));
  assert.deepEqual(capability.scxml.profiles, scxmlProfiles);
  assert.equal(capability.scxml.coordinates, false);
  const document = await readFile(new URL('../' + capability.scxml.reference, import.meta.url), 'utf8');
  assert.match(document, /Event-only profile/);
});
