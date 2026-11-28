import assert from 'node:assert/strict';
import { once } from 'node:events';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import {
  createMemoryLibraryResolver, createRenderFingerprint, extractDiagramMetadata, parseText, renderSvg,
  rendererNames, withRenderFingerprint,
} from '../dist/index.js';
import { zipRecords } from './fixtures/zip-records.mjs';

const zip = modules => zipRecords(Object.entries(modules).map(([name, source]) => ({ name, source }))).bytes;
const bytes = zip({
  'diagram.ink': 'class Desk\n!$data=%load_json("records.json")\njson Routes $data\nDesk -- Routes : $data.stage',
  'records.json': '{"stage":"draft","stage":"ready","id":90071992547409937}',
  'class.ink': 'class Archived',
  'kit/entry.ink': '!include sibling.ink',
  'kit/sibling.ink': 'class Sibling',
  'bad.ink': '!include missing.ink',
});
const archive = bytes.toString('base64');
const diagram = '!import kit.zip\n!include diagram.ink';
const supplied = { sourceName: 'render.ink', archives: { 'kit.zip': archive } };
const library = createMemoryLibraryResolver({ 'kit.zip': bytes });
const endpoint = fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url));
const client = new Client({ name: 'source-library-checks', version: '1.0.0' });
const call = (method, args) => client.callTool({ name: `inkstick_${method}`, arguments: args });

let dir;
before(async () => {
  dir = await mkdtemp(join(tmpdir(), 'inkstick-mcp-archives-'));
  await writeFile(join(dir, 'ambient.zip'), bytes);
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [endpoint], cwd: dir, stderr: 'pipe' }));
});
after(async () => {
  await client.close();
  await rm(dir, { recursive: true, force: true });
});

test('advertises archive capabilities and validates supplied ZIP data over MCP', async () => {
  const discovery = (await call('notations', {})).structuredContent.preprocessing.libraries;
  assert.deepEqual(discovery.formats, ['ZIP', 'JAR']);
  assert.match(discovery.mcp, /preprocess\.archives/);
  assert.equal(discovery.limits.libraries, 64);
  assert.equal(discovery.reference, 'docs/archive-libraries.md');
  const result = await call('validate', { diagram, preprocess: supplied });
  assert.deepEqual(result.structuredContent, { ok: true, diagnostics: [] });
});

test('renders the exact archive-backed model and seeded SVG produced by the SDK', async () => {
  const options = { sourceName: supplied.sourceName, library };
  for (const renderer of rendererNames) {
    const result = await call('render', { diagram, preprocess: supplied, format: 'svg', metadata: true, renderer });
    assert.equal(result.isError, undefined, JSON.stringify(result.structuredContent));
    const svg = Buffer.from(result.content[1].resource.blob, 'base64').toString();
    assert.equal(svg, await renderSvg(diagram, { preprocess: options, metadata: true, renderer }));
    assert.deepEqual(result.structuredContent.model, parseText(diagram, options));
    assert.equal(extractDiagramMetadata(svg).source, diagram);
    assert.match(svg, /90071992547409937/);
  }
});

test('reports invalid Base64, noncanonical pad bits and duplicate names as bundle errors', async () => {
  for (const [archives, message] of [
    [{ 'kit.zip': '***=' }, /require standard padded Base64/],
    [{ 'kit.zip': 'Zh==' }, /not canonical/],
    [{ 'kit.zip': archive, './kit.zip': archive }, /Duplicate normalized archive name/],
  ]) {
    const args = { diagram, preprocess: { archives } };
    const validated = await call('validate', args);
    assert.equal(validated.structuredContent.ok, false);
    const rendered = await call('render', { ...args, format: 'svg' });
    assert.equal(rendered.isError, true);
    for (const result of [validated, rendered]) {
      const diagnostic = result.structuredContent.diagnostics[0];
      assert.equal(diagnostic.path, 'preprocess.archives');
      assert.equal(diagnostic.code, 'schema');
      assert.match(diagnostic.message, message);
    }
    assert.match(validated.structuredContent.diagnostics[0].hint, /padded Base64/);
    assert.match(rendered.structuredContent.diagnostics[0].hint, /unencrypted ZIP\/JAR/);
  }
  const freshness = await call('check_freshness', {
    diagram, image: '<svg/>', format: 'svg', preprocess: { archives: { 'kit.zip': '***=' } },
  });
  assert.equal(freshness.structuredContent.diagnostics[0].code, 'freshness');
  assert.match(freshness.structuredContent.diagnostics[0].message, /standard padded Base64/);
});

test('bounds the supplied bundle count before constructing any archives', async () => {
  const archives = Object.fromEntries(Array.from({ length: 65 }, (_, index) => [`item-${index}.zip`, '']));
  const result = await call('validate', { diagram, preprocess: { archives } });
  assert.equal(result.structuredContent.ok, false);
  assert.match(result.structuredContent.diagnostics[0].message, /64 libraries/);
});

test('resolves supplied URL archive names without consulting its server or the filesystem', async t => {
  let hits = 0;
  const server = createServer((_request, response) => { hits++; response.end(bytes); });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => {
    const closed = once(server, 'close');
    server.close();
    server.closeAllConnections();
    await closed;
  });
  const origin = `http://127.0.0.1:${server.address().port}`;
  const remote = await call('validate', {
    diagram: '!import ./kit.zip\n!include class.ink',
    preprocess: { sourceName: `${origin}/root.ink`, archives: { [`${origin}/kit.zip`]: archive } },
  });
  assert.equal(remote.structuredContent.ok, true);
  for (const target of [`${origin}/kit.zip`, 'ambient.zip']) {
    const absent = await call('validate', { diagram: `!import ${target}\n!include class.ink` });
    assert.equal(absent.structuredContent.ok, false);
    assert.equal(absent.structuredContent.diagnostics[0].code, 'text-unsupported');
  }
  assert.equal(hits, 0);
});

test('keeps explicit supplied modules and physical member lookups in the same precedence order', async () => {
  const result = await call('render', {
    diagram: '!import kit.zip\n!include class.ink\n!include kit/entry.ink',
    preprocess: { ...supplied, modules: { 'class.ink': 'class Explicit', 'sibling.ink': 'class Wrong' } },
    format: 'svg',
  });
  assert.equal(result.isError, undefined);
  assert.deepEqual(result.structuredContent.model.nodes.map(node => node.id), ['Explicit', 'Sibling']);
  const bad = await call('validate', { diagram: '!import kit.zip\n!include bad.ink', preprocess: supplied });
  const diagnostic = bad.structuredContent.diagnostics[0];
  assert.equal(diagnostic.location.file, 'archive:///kit.zip/bad.ink');
  assert.equal(diagnostic.expansionTrace[0].line, 2);
});

test('renders a later selected document that uses an archive imported by the first', async () => {
  const source = '@startuml(id=first) first\n!import kit.zip\n!include class.ink\n@enduml\n' +
    '@startuml(id=review) review\n!include class.ink\nclass Reviewer\n@enduml';
  const result = await call('render', { diagram: source, format: 'svg', metadata: true, document: 'review', preprocess: supplied });
  assert.equal(result.isError, undefined, JSON.stringify(result.structuredContent));
  const svg = Buffer.from(result.content[1].resource.blob, 'base64').toString();
  const receipt = extractDiagramMetadata(svg);
  assert.equal(receipt.document.sourceId, 'review');
  assert.deepEqual(receipt.model.nodes.map(node => node.id), ['Archived', 'Reviewer']);
});

test('uses supplied archive snapshots in freshness checks', async () => {
  const model = parseText(diagram, { library });
  const image = withRenderFingerprint(await renderSvg(model, { metadata: true }), createRenderFingerprint(model));
  const args = { diagram, image, format: 'svg', preprocess: supplied };
  const fresh = await call('check_freshness', args);
  assert.deepEqual(fresh.structuredContent, { ok: true, fresh: true, reason: 'fresh', sourceMatches: true });
  const changed = zip({ 'diagram.ink': 'class Refreshed' }).toString('base64');
  const stale = await call('check_freshness', { ...args, preprocess: { archives: { 'kit.zip': changed } } });
  assert.equal(stale.structuredContent.reason, 'model-changed');
});
