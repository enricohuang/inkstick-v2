import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { diagram, exportFormats, iterateLatexDocuments, renderLatex, renderLatexDocuments, latexMimeType } from '@inkstick/core';
import { writeRenderArtifact } from '../dist/cli-render-output.js';
import { encodeSvgExport } from '../dist/render/export-format.js';
import { visualArtifactBytes, visualAssetResources } from '../dist/mcp-visual-assets.js';

const documents = await readFile(new URL('../examples/visio-documents.ink', import.meta.url), 'utf8');
const single = 'title Shelf intake\nclass Parcel';
const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const mcp = fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url));
const run = (source, ...args) => spawnSync(process.execPath, [cli, 'render', '-', ...args], { input: source, encoding: 'utf8', maxBuffer: 8_000_000 });
const client = new Client({ name: 'latex-export-test', version: '1.0.0' });
const call = (name, options = {}) => client.callTool({ name: 'inkstick_' + name, arguments: options });
const resources = reply => reply.content.filter(item => item.type === 'resource').map(item => item.resource);
const tex = artifact => Buffer.from(artifact.blob, 'base64').toString('utf8');
const preamble = /\\documentclass\[tikz,border=0bp\]\{standalone\}/;

before(() => client.connect(new StdioClientTransport({ command: process.execPath, args: [mcp], stderr: 'pipe' })));
after(() => client.close());

test('Both TeX modes stream and collect the shared logical and physical filenames', async () => {
  for (const mode of [true, false]) {
    const options = { preamble: mode };
    const expected = await renderLatexDocuments(documents, options), streamed = [];
    for await (const drawing of iterateLatexDocuments(documents, options)) streamed.push(drawing);
    assert.deepEqual(streamed, expected);
    assert.deepEqual(expected.map(row => row.artifact.fileName), ['stock.tex', 'stock_001.tex', 'route.tex', 'route_001.tex']);
    assert.ok(expected.every(row => row.artifact.format === (mode ? 'latex' : 'latex:nopreamble') && preamble.test(row.tex) === mode));
  }
});

test('TeX selection bounds the collection and load-time includes run once', async () => {
  await assert.rejects(renderLatexDocuments(documents, { maxExports: 2 }), /maxExports/);
  await assert.rejects(renderLatexDocuments(documents, { maxExports: 0 }), /positive safe integer/);
  const chosen = await renderLatexDocuments(documents, { document: 'handoff', page: 2, metadata: true, maxExports: 1 });
  assert.equal(chosen.length, 1);
  assert.equal(chosen[0].artifact.fileName, 'route_001.tex');
  assert.match(chosen[0].tex, /Inkstick-Metadata-UTF8-Hex/);
  assert.match(chosen[0].tex, /\\href\{\\#collect\}/);
  assert.doesNotMatch(chosen[0].tex, /\\href\{\\#submit\}/);
  let calls = 0;
  const include = ({ target }) => { calls++; return { id: target, source: 'class Parcel' }; };
  await renderLatexDocuments('!include single.ink', { preprocess: { include } });
  assert.ok((await renderLatexDocuments(diagram('class').class('Receipt')))[0].glyphCount > 0);
  assert.equal(calls, 1);
});

test('CLI infers standalone .tex and exports asset-free pictures to stdout', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'inkstick-latex-cli-'));
  try {
    const path = join(folder, 'intake.tex');
    const standalone = run(single, '-o', path, '--metadata', '--renderer', 'excalidraw');
    assert.equal(standalone.status, 0, standalone.stderr);
    const expected = await renderLatex(single, { metadata: true, renderer: 'excalidraw' });
    assert.equal(await readFile(path, 'utf8'), expected.tex);
    assert.match(standalone.stderr, / pt → /);
    const embedded = run(single, '--format', 'latex:nopreamble');
    assert.equal(embedded.status, 0, embedded.stderr);
    assert.doesNotMatch(embedded.stdout, preamble);
    assert.equal(embedded.stdout, (await renderLatex(single, { preamble: false })).tex);
  } finally { await rm(folder, { recursive: true, force: true }); }
});

test('CLI selected and batched TeX files use the same book order and filenames as SDK', async () => {
  const folder = await mkdtemp(join(tmpdir(), 'inkstick-latex-documents-'));
  try {
    const options = { preamble: false, page: 2, document: 'handoff', metadata: true, renderer: 'excalidraw' };
    const selected = run(documents, '--format', 'latex:nopreamble', '--document', 'handoff', '--page', '2', '--renderer', 'excalidraw', '--metadata');
    assert.equal(selected.status, 0, selected.stderr);
    assert.equal(selected.stdout, (await renderLatexDocuments(documents, options))[0].tex);
    const collection = run(documents, '--format', 'latex', '--output-dir', folder);
    assert.equal(collection.status, 0, collection.stderr);
    const rows = await renderLatexDocuments(documents);
    assert.deepEqual((await readdir(folder)).sort(), rows.map(row => row.artifact.fileName).sort());
    for (const row of rows) assert.equal(await readFile(join(folder, row.artifact.fileName), 'utf8'), row.tex);
  } finally { await rm(folder, { recursive: true, force: true }); }
});

test('Live MCP discovers both TeX modes and serves a whole drawing resource', async () => {
  const exports = (await call('notations')).structuredContent.exports;
  assert.deepEqual(exports.latex.formats, ['latex', 'latex:nopreamble']);
  assert.ok(exports.latex.formats.every(mode => exportFormats.includes(mode)));
  for (const mode of exports.latex.formats) {
    const reply = await call('render', { diagram: single, format: mode, renderer: 'inkstick' });
    assert.equal(reply.isError ?? false, false);
    const [resource] = resources(reply);
    assert.equal(resource.mimeType, latexMimeType);
    assert.match(resource.uri, /\/diagram\.tex$/);
    const expected = await renderLatex(single, { preamble: mode === 'latex' });
    assert.equal(tex(resource), expected.tex);
    assert.equal(reply.structuredContent.outputUnits, expected.units);
    assert.deepEqual(reply.structuredContent.latex, { pathCount: expected.pathCount, glyphCount: expected.glyphCount,
      linkCount: expected.linkCount, fallbacks: [], assets: [] });
  }
});

test('MCP selected page carries portable metadata with the same TeX bytes', async () => {
  const options = { document: 'handoff', page: 2, renderer: 'excalidraw', metadata: true };
  const result = await call('render', { diagram: documents, format: 'latex:nopreamble', ...options });
  assert.equal(result.isError ?? false, false);
  const [selected] = result.structuredContent.outputs;
  const [expected] = await renderLatexDocuments(documents, { ...options, preamble: false });
  assert.equal(selected.artifact.fileName, 'route_001.tex');
  assert.equal(selected.outputUnits, expected.units);
  assert.equal(selected.latex.linkCount, 1);
  assert.equal(tex(resources(result)[0]), expected.tex);
  assert.equal(selected.assets, undefined);
});

test('The CLI and MCP transport preserve each PNG sidecar and its relative path', async () => {
  const artwork = '<svg xmlns="http://www.w3.org/2000/svg" width="192" height="144">' +
    '<rect x="12" y="20" width="40" height="30" fill="green" opacity=".5"/></svg>';
  const encoded = await encodeSvgExport(artwork, 'latex:nopreamble');
  assert.equal(encoded.latex.assets.length, 1);
  const [asset] = encoded.assets;
  const target = join(tmpdir(), 'review', 'handoff.tex');
  const rows = [];
  const collect = async (data, path) => rows.push({ path, data });
  await assert.rejects(writeRenderArtifact(encoded, undefined, collect), /with media assets needs -o PATH/);
  assert.deepEqual(rows, []);
  await writeRenderArtifact(encoded, target, collect);
  assert.deepEqual(rows, [{ path: join(tmpdir(), 'review', asset.path), data: asset.data }, { path: target, data: encoded.data }]);
  const uri = 'inkstick://render/example/handoff.tex';
  const [resource] = visualAssetResources(uri, encoded.assets);
  assert.equal(resource.resource.uri, 'inkstick://render/example/' + asset.path);
  assert.equal(resource.resource.mimeType, 'image/png');
  assert.deepEqual(Buffer.from(resource.resource.blob, 'base64'), asset.data);
  assert.equal(visualArtifactBytes(encoded), Buffer.byteLength(encoded.data) + asset.data.length);
});

test('LaTeX converts one measured fixture for every family in both styles', async () => {
  const names = ['class', 'object', 'component', 'composite-structure', 'package-diagram', 'deployment',
    'use-case', 'profile', 'activity', 'state', 'communication', 'interaction-overview', 'flowchart', 'sequence', 'timing'];
  for (const name of names) {
    const input = JSON.parse(await readFile(new URL(`../examples/${name}.json`, import.meta.url), 'utf8'));
    for (const renderer of ['inkstick', 'excalidraw']) {
      const drawing = await renderLatex(input, { renderer, preamble: false });
      assert.ok(drawing.pathCount > 0 && drawing.glyphCount > 0, name + '/' + renderer);
      assert.doesNotMatch(drawing.tex, preamble);
    }
  }
});
