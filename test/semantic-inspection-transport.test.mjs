import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { editNativeProfiles, inspectNativeDocument } from '@inkstick/core';
import { catalogueTemplateWorkspace } from '../examples/semantic/catalogue-template-view.mjs';
import { catalogueRef } from '../examples/semantic/catalogue-template-transfer.mjs';
import { catalogueProfileRef, libraryProfileView } from '../examples/semantic/library-profile-view.mjs';
import { libraryRef, libraryWorkspace } from '../examples/semantic/library-workspace.mjs';

const bin = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const server = fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url));
const client = new Client({ name: 'inkstick semantic inspection', version: '1.0.0' });
before(() => client.connect(new StdioClientTransport({ command: process.execPath, args: [server], stderr: 'pipe' })));
after(() => client.close());
const inspect = args => client.callTool({ name: 'inkstick_semantic_inspect', arguments: args });
const cli = (source, ...args) => spawnSync(process.execPath, [bin, 'semantic-inspect', '-', ...args], {
  input: source, encoding: 'utf8', maxBuffer: 4 * 1024 * 1024,
});

test('CLI selected queries and live MCP carry the same passive SDK report', async () => {
  const model = catalogueTemplateWorkspace();
  const options = {
    templateTransfers: [catalogueRef('BookBinding')],
    classifierCompositions: [catalogueRef('BookCatalogue')],
    valueQueries: [{ value: catalogueRef('defaultPageSize'), query: 'integerValue' }],
  };
  const response = cli(JSON.stringify(model), '--json',
    '--template-transfers', JSON.stringify(options.templateTransfers),
    '--classifier-compositions', JSON.stringify(options.classifierCompositions),
    '--value-queries', JSON.stringify(options.valueQueries));
  assert.equal(response.status, 0, response.stderr);
  const expected = inspectNativeDocument(model, options);
  assert.deepEqual(JSON.parse(response.stdout), expected);
  const reply = await inspect({ model, ...options });
  assert.equal(reply.isError, undefined);
  assert.deepEqual(reply.structuredContent, expected);
});

test('CLI preserves partial, inconclusive and rejected exit statuses', () => {
  const data = JSON.stringify(libraryWorkspace().model);
  const success = cli(data);
  assert.equal(success.status, 0, success.stderr);
  assert.match(success.stdout, /Native UML inspection: partial/);
  const limited = cli(data, '--max-reference-facts', '1', '--json');
  assert.equal(limited.status, 2, limited.stderr);
  assert.equal(JSON.parse(limited.stdout).status, 'inconclusive');
  const invalid = cli('{"format":', '--json');
  assert.equal(invalid.status, 1);
  assert.equal(JSON.parse(invalid.stdout).status, 'rejected');
});

test('CLI requires JSON output for an explicit typed query selection', () => {
  const response = cli(JSON.stringify(libraryWorkspace()), '--redefinition-checks');
  assert.equal(response.status, 1);
  assert.match(response.stderr, /--redefinition-checks requires --json/);
});

test('MCP discovery publishes the native inspection entry point', async () => {
  const tools = (await client.listTools()).tools;
  const tool = tools.find(item => item.name === 'inkstick_semantic_inspect');
  assert.ok(tool.inputSchema.properties.templateTransfers);
  assert.ok(tool.inputSchema.properties.profileEdits);
  const notation = await client.callTool({ name: 'inkstick_notations', arguments: {} });
  assert.equal(notation.structuredContent.nativeSemantics.inspectTool, tool.name);
});

test('MCP profile edits return a fresh atomic result and inspect that model', async () => {
  const { workspace: { model } } = libraryProfileView();
  const before = structuredClone(model);
  const profileEdits = [{
    op: 'set-tag', instance: libraryRef('bookAudit'), property: catalogueProfileRef('reviewer'), values: ['Grace'],
  }];
  const expected = editNativeProfiles({ format: 'inkstick.profile-edit', version: 1, model, edits: profileEdits });
  const reply = await inspect({ model, profileEdits });
  assert.equal(reply.isError, undefined);
  assert.deepEqual(reply.structuredContent, { ...inspectNativeDocument(expected.model), profileEdit: expected });
  assert.deepEqual(model, before);
});

test('MCP profile completeness mode requires an explicit edit array', async () => {
  const { workspace: { model } } = libraryProfileView();
  const unavailable = await inspect({ model, completeApplications: true });
  assert.equal(unavailable.isError, true);
  assert.equal(unavailable.structuredContent.diagnostics[0].code, 'profile-completion-option-scope');
  const available = await inspect({ model, completeApplications: true, profileEdits: [] });
  assert.equal(available.structuredContent.profileEdit.completeApplications, true);
});
