import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { createMemorySourceCatalog, createRenderFingerprint, parseText, renderSvg, withRenderFingerprint } from '@inkstick/core';

const executable = fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url));
const example = fileURLToPath(new URL('../examples/source-catalog-mcp.mjs', import.meta.url));
const client = new Client({ name: 'supplied-catalog-checks', version: '1.0.0' });
const call = (method, args) => client.callTool({ name: `inkstick_${method}`, arguments: args });
const catalog = {
  themes: { bluegray: '!include paint.iuml' },
  themeModules: { 'paint.iuml': 'title Harbor review\nskinparam BackgroundColor #f0f8fc' },
  standardLibraries: { yard: { modules: { 'kinds/load.iuml': 'class Pickup' } } },
};
const diagram = '!theme bluegray\n!include <yard/kinds/load>';
const preprocess = { catalog, sourceName: 'yard.ink' };
const options = { preprocess: { catalog: createMemorySourceCatalog(catalog), sourceName: 'yard.ink' }, metadata: true };

before(async () => {
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [executable], stderr: 'pipe' }));
});
after(() => client.close());

test('live discovery advertises the bounded source catalog transport', async () => {
  const tools = (await client.listTools()).tools;
  const spec = tools.find(tool => tool.name === 'inkstick_render');
  assert.ok(spec.inputSchema.properties.preprocess.properties.catalog);
  const notations = (await call('notations', {})).structuredContent;
  assert.match(notations.preprocessing.catalogs.mcp, /preprocess\.catalog/);
  assert.equal(notations.preprocessing.catalogs.limits.modules, 1000);
});

test('MCP uses the same canonical source result as the SDK across two renderers', async () => {
  assert.deepEqual((await call('validate', { diagram, preprocess })).structuredContent, { ok: true, diagnostics: [] });
  for (const renderer of ['inkstick', 'excalidraw']) {
    const result = await call('render', { diagram, preprocess, format: 'svg', renderer, metadata: true });
    assert.equal(result.isError, undefined);
    const resource = result.content.find(entry => entry.type === 'resource').resource;
    const svg = Buffer.from(resource.blob, 'base64').toString();
    assert.equal(svg, await renderSvg(diagram, { ...options, renderer }));
    const local = parseText(diagram, options.preprocess);
    assert.deepEqual(result.structuredContent.model, local);
    const image = withRenderFingerprint(svg, createRenderFingerprint(local, { renderer }));
    const freshness = await call('check_freshness', { diagram, preprocess, image, format: 'svg', renderer });
    assert.equal(freshness.structuredContent.ok, true);
    assert.equal(freshness.structuredContent.fresh, true, JSON.stringify(freshness.structuredContent));
  }
});

test('catalog path errors and source errors have distinct ownership', async () => {
  const invalid = { themes: { harbor: { source: '', modules: { '../parent.iuml': 'title Caller' } } } };
  const refused = await call('validate', { diagram, preprocess: { catalog: invalid } });
  assert.equal(refused.structuredContent.ok, false);
  assert.equal(refused.structuredContent.diagnostics[0].path, 'preprocess.catalog');
  assert.match(refused.structuredContent.diagnostics[0].message, /inside their namespace/);
  const missing = await call('validate', { diagram: '!include <yard/unknown>', preprocess });
  assert.equal(missing.structuredContent.ok, false);
  assert.equal(missing.structuredContent.diagnostics[0].location.file, 'yard.ink');
  const malformed = { themes: { broken: '!include missing.iuml' } };
  const error = await call('validate', { diagram: '!theme broken\nclass Depot', preprocess: { catalog: malformed } });
  assert.equal(error.structuredContent.diagnostics[0].location.file, 'theme:///broken/puml-theme-broken.puml');
});

test('the stdio example produces a document with the supplied catalog', () => {
  const svg = execFileSync(process.execPath, [example], { encoding: 'utf8' });
  assert.match(svg, /<svg\b/);
  assert.match(svg, /LoadingQueue/);
  assert.match(svg, /#f0f8fc/);
});
