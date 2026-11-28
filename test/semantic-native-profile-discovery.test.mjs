import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import {
  getEclipseUml2XmiCapabilities, getNativeProfileCapabilities, getNativeXmiIdentityCapabilities,
  nativeExpandedProfileTargets, nativeProfileSources, nativeXmiProfileInfo, umlDiagramXmiProfileCapabilities,
} from '@inkstick/core';

test('Profile discovery binds the actual target, carrier policies and immutable public sources', () => {
  const capability = getNativeProfileCapabilities();
  assert.deepEqual(capability.expandedProfiles.targets, nativeExpandedProfileTargets);
  assert.equal(capability.expandedProfiles.activeBasePropertiesPerInstance, 1);
  assert.deepEqual(capability.sources, nativeProfileSources);
  assert.equal(nativeProfileSources.find(row => row.id === 'XMI25-ptc-2014-09-21').sha256,
    nativeXmiProfileInfo.sourceSha256);
  assert.equal(capability.targetInterchange.mappingMofDependency, '2.4.2');
  assert.equal(capability.targetInterchange.formalEditionClaim, false);
  assert.ok(nativeProfileSources.every(row => row.url.startsWith('https://www.omg.org/spec/') && Object.isFrozen(row)));
});

test('the default semantic-capabilities CLI and live MCP disclose the same Profile data', async () => {
  const path = name => fileURLToPath(new URL('../dist/' + name, import.meta.url));
  const local = spawnSync(process.execPath, [path('cli.js'), 'semantic-capabilities', '--json'], { encoding: 'utf8' });
  assert.equal(local.status, 0, local.stderr);
  const capability = getNativeProfileCapabilities();
  assert.deepEqual(JSON.parse(local.stdout), capability);
  const tool = new Client({ name: 'profile-discovery-control', version: '1.0.0' });
  try {
    await tool.connect(new StdioClientTransport({ command: process.execPath, args: [path('mcp-cli.js')], stderr: 'pipe' }));
    const reply = await tool.callTool({ name: 'inkstick_notations', arguments: {} });
    assert.equal(reply.isError, undefined);
    assert.deepEqual(reply.structuredContent.nativeSemantics.profiles, capability);
  } finally {
    await tool.close();
  }
});

test('Profile discovery links to the shipped edit schema and runnable workflow guide', async () => {
  const { authoring } = getNativeProfileCapabilities();
  const load = path => readFile(new URL('../' + path, import.meta.url), 'utf8');
  const schema = JSON.parse(await load(authoring.editSchema));
  assert.equal(schema.properties.format.const, 'inkstick.profile-edit');
  const guide = await load(authoring.workflowReference);
  assert.match(guide, /audit-profile-edits\.mjs --request \| inkstick semantic-profile-edit/);
});

test('existing XMI and UMLDI interchanges have exclusive CLI discovery and matching MCP metadata', async () => {
  const path = name => fileURLToPath(new URL('../dist/' + name, import.meta.url));
  const cli = args => spawnSync(process.execPath, [path('cli.js'), ...args], { encoding: 'utf8' });
  const tool = new Client({ name: 'interchange-discovery-control', version: '1.0.0' });
  try {
    await tool.connect(new StdioClientTransport({ command: process.execPath, args: [path('mcp-cli.js')], stderr: 'pipe' }));
    const { structuredContent: { nativeSemantics } } = await tool.callTool({ name: 'inkstick_notations', arguments: {} });
    const options = [
      ['--eclipse-uml2-adapter', getEclipseUml2XmiCapabilities(), nativeSemantics.modelInterchange.vendorAdapters[0]],
      ['--xmi-identity-capabilities', getNativeXmiIdentityCapabilities(), nativeSemantics.modelInterchange.identities],
      ['--diagram-profile-capabilities', umlDiagramXmiProfileCapabilities, nativeSemantics.diagramInterchange.profileMode],
    ];
    for (const [option, sdk, mcp] of options) {
      const local = cli(['semantic-capabilities', option, '--json']);
      assert.equal(local.status, 0, local.stderr);
      assert.deepEqual(JSON.parse(local.stdout), sdk);
      assert.deepEqual(mcp, sdk);
    }
    assert.equal(cli(['semantic-capabilities', '--xmi-identity-capabilities', '--class-views']).status, 1);
    assert.equal(cli(['render', 'missing.ink', '--eclipse-uml2-adapter']).status, 1);
  } finally {
    await tool.close();
  }
});
