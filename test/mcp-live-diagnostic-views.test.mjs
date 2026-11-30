import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { test } from 'node:test';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { createRenderFingerprint, render, withRenderFingerprint } from '@inkstick/core';

const cli = fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url));
const source = '@startuml\ntestdot\n@enduml';
const executable = '<inkstick-missing-dot>';

async function withClient(args, visit) {
  const client = new Client({ name: 'live-diagnostic-report', version: '1.0.0' });
  const transport = new StdioClientTransport({ command: process.execPath, args: [cli, ...args], stderr: 'pipe' });
  try {
    await client.connect(transport);
    await visit((name, params) => client.callTool({ name: 'inkstick_' + name, arguments: params }));
  } finally {
    await client.close();
    await transport.close();
  }
}

test('MCP discovers and returns live Graphviz reports on SVG and terminal responses', () =>
  withClient(['--dot-path', 'vizjs'], async call => {
    const capability = (await call('notations', {})).structuredContent.diagnosticViews;
    assert.equal(capability.kind, 'graphviz');
    assert.equal(capability.canonical.emptyView, true);
    for (const format of ['svg', 'utxt']) {
      const response = await call('render', { diagram: source, format });
      assert.ok(!response.isError);
      const result = response.structuredContent;
      assert.equal(result.diagnosticReport.ok, true);
      assert.equal(result.diagnosticReport.runtime.kind, 'wasm');
      assert.deepEqual(result.model.diagnosticView, { kind: 'graphviz' });
    }
    const { svg } = await render(source, { metadata: true });
    const receipt = withRenderFingerprint(svg, createRenderFingerprint(source));
    const checked = await call('check_freshness', { diagram: source, image: receipt, format: 'svg' });
    assert.deepEqual(checked.structuredContent, { ok: true, fresh: false, reason: 'live-view', sourceMatches: true });
  }));

test('selected MCP pages keep trusted host failure status and reject executable input keys', () =>
  withClient(['--dot-path', executable, '--strict-graphviz'], async call => {
    const response = await call('render', { diagram: source, format: 'svg', page: 1 });
    assert.ok(!response.isError);
    const result = response.structuredContent;
    assert.equal(result.diagnosticReport.ok, false);
    assert.equal(result.diagnosticReport.requested.executable, executable);
    assert.equal(result.outputs[0].diagnosticReport.diagnostics[0].code, 'graphviz-executable');
    assert.equal(result.outputs[0].diagnosticReport.diagnostics[0].location.line, 2);
    assert.ok((await call('render', { diagram: source, graphviz: { executable: 'dot' } })).isError);
  }));
