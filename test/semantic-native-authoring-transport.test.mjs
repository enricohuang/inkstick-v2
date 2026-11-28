import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test, { after, before } from 'node:test';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { authorNativeUmlRequest, getNativeUmlAuthoringCapabilities } from '@inkstick/core';
import { parcelAuthoringRequest } from '../examples/semantic/parcel-authoring-request.mjs';
import { lockerReconciliationDeclarations } from '../examples/semantic/locker-reconciliation.mjs';
import { parcelTextReconciliation } from '../examples/semantic/parcel-text-reconciliation.mjs';

const cliPath = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const mcpPath = fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url));
const client = new Client({ name: 'native-authoring-controls', version: '1.0.0' });
before(() => client.connect(new StdioClientTransport({ command: process.execPath, args: [mcpPath], stderr: 'pipe' })));
after(() => client.close());

const cli = (args, input) => spawnSync(process.execPath, [cliPath, ...args], {
  input, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024,
});
const mcp = request => client.callTool({ name: 'inkstick_semantic_author', arguments: { request } });
const envelope = (operation, fields) => ({ format: 'inkstick.native-uml-authoring', version: 1, operation, ...fields });
const assertSurfaces = async request => {
  const text = JSON.stringify(request);
  const sdk = authorNativeUmlRequest(text);
  const local = cli(['semantic-author', '-', '--json'], text);
  assert.equal(local.status, 0, local.stderr);
  assert.deepEqual(JSON.parse(local.stdout), sdk);
  const reply = await mcp(request);
  assert.equal(reply.isError, undefined, reply.content[0].text);
  assert.deepEqual(reply.structuredContent, sdk);
  return sdk;
};

test('typed build and reconciliation agree in SDK, CLI and live MCP', async () => {
  const { before, after, decisions } = lockerReconciliationDeclarations();
  const existing = await assertSurfaces(envelope('build', { specification: before, options: { sourceName: 'locker.json' } }));
  const result = await assertSurfaces(envelope('reconcile', {
    specification: after, existing, options: { ...decisions, sourceName: 'locker.json' },
  }));
  assert.deepEqual(result.reconciliation.retainedViews, ['operations']);
});

test('compact compile and reconciliation agree in SDK, CLI and live MCP', async () => {
  const existing = await assertSurfaces(parcelAuthoringRequest());
  const { revision, options } = parcelTextReconciliation();
  const result = await assertSurfaces(envelope('reconcile-text', { text: revision, existing, options }));
  assert.ok(result.reconciliation.reused.length > 0);
});

test('CLI and MCP authoring discovery share SDK data and public source locators', async () => {
  const capabilities = getNativeUmlAuthoringCapabilities();
  const local = cli(['semantic-capabilities', '--authoring', '--json']);
  assert.equal(local.status, 0, local.stderr);
  assert.deepEqual(JSON.parse(local.stdout), capabilities);
  const reply = await client.callTool({ name: 'inkstick_notations', arguments: {} });
  assert.deepEqual(reply.structuredContent.nativeSemantics.authoring, capabilities);
  const sources = JSON.parse(await readFile(new URL('../' + capabilities.nativeText.publicSourcePins, import.meta.url), 'utf8'));
  assert.deepEqual(sources.sources.map(row => row.url), ['https://plantuml.com/class-diagram', 'https://plantuml.com/sequence-diagram']);
});

test('refusals return matched located diagnostics and preserve an existing CLI output file', async () => {
  const root = await mkdtemp(join(tmpdir(), 'inkstick-authoring-'));
  try {
    const output = join(root, 'result.json');
    await writeFile(output, 'keep this file\n');
    const request = parcelAuthoringRequest();
    request.options = { ...request.options, maxAuthoringSteps: authorNativeUmlRequest(request).work.usedAuthoringSteps - 1 };
    const local = cli(['semantic-author', '-', '--json', '-o', output], JSON.stringify(request));
    assert.equal(local.status, 2, local.stderr);
    assert.equal(local.stdout, '');
    const reply = await mcp(request);
    assert.equal(reply.isError, true);
    assert.deepEqual(JSON.parse(local.stderr).diagnostics, reply.structuredContent.diagnostics);
    assert.equal(reply.structuredContent.workspace, undefined);
    assert.equal(await readFile(output, 'utf8'), 'keep this file\n');
  } finally {
    await rm(root, { recursive: true, force: true });
  }
});
