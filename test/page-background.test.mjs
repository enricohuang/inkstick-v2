import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';
import { Resvg } from '@resvg/resvg-js';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { BackgroundPaintSchema, LinearGradientSchema, PageStyleSchema, diagram, parseModel, render, renderLatex, renderPage } from '@inkstick/core';

const input = JSON.parse(await readFile(new URL('../examples/page-background.json', import.meta.url), 'utf8'));
const page = direction => ({ background: { kind: 'linear-gradient', from: '#F00', to: '#0000FF', direction } });
const pixel = (picture, x, y) =>
  [...picture.pixels.subarray((y * picture.width + x) * 4, (y * picture.width + x) * 4 + 4)];
const rendered = svg => new Resvg(svg, { font: { loadSystemFonts: false } }).render();
const svgGradient = svg => /<linearGradient id="([^"]+)"[^>]*>[\s\S]*?<\/linearGradient>/.exec(svg);

const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
const mcp = fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url));
const client = new Client({ name: 'page-background-transport', version: '1.0.0' });

before(() => client.connect(new StdioClientTransport({ command: process.execPath, args: [mcp], stderr: 'pipe' })));
after(() => client.close());

test('Page background schemas are strict and builder output matches canonical input', () => {
  const pageStyle = page('vertical');
  assert.deepEqual(PageStyleSchema.parse(pageStyle), pageStyle);
  assert.deepEqual(LinearGradientSchema.parse(pageStyle.background), BackgroundPaintSchema.parse(pageStyle.background));
  assert.ok(!PageStyleSchema.safeParse({ background: { ...pageStyle.background, x: 20 } }).success);
  assert.ok(!LinearGradientSchema.safeParse({ ...pageStyle.background, direction: 'forward' }).success);
  assert.ok(!BackgroundPaintSchema.safeParse('nonexistentcolor').success);
  const builder = diagram('class', { pageStyle }).class('Depot');
  const canonical = { type: 'class', pageStyle, nodes: [{ id: 'Depot', kind: 'class', label: 'Depot' }] };
  assert.deepEqual(builder.build(), parseModel(canonical));
});

test('Background painting preserves layout and uses the same resolved paint across measured styles', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const original = await render({ ...input, pageStyle: undefined }, { renderer });
    const result = await render(input, { renderer, metadata: true });
    assert.deepEqual(result.document, original.document);
    assert.deepEqual(result.layout, original.layout);
    const [, id] = svgGradient(result.svg);
    assert.match(result.svg, new RegExp(`<rect width="100%" height="100%" fill="url\\(#${id}\\)"/>`));
    const next = await render({ ...input, seed: 139 }, { renderer });
    assert.equal(svgGradient(next.svg)[1], id);
    assert.notEqual(next.svg, result.svg);
  }
});

test('All four page axes place the authored gradient stops in their measured corners', async () => {
  for (const [axis, start, end] of [
    ['horizontal', (w, h) => [7, 7], (w, h) => [w - 8, 7]],
    ['vertical', (w, h) => [7, 7], (w, h) => [7, h - 8]],
    ['diagonal-down', (w, h) => [7, 7], (w, h) => [w - 8, h - 8]],
    ['diagonal-up', (w, h) => [7, h - 8], (w, h) => [w - 8, 7]],
  ]) {
    const picture = rendered((await render({ ...input, pageStyle: page(axis) })).svg);
    const a = pixel(picture, ...start(picture.width, picture.height));
    const b = pixel(picture, ...end(picture.width, picture.height));
    assert.ok(a[0] > 220 && a[2] < 35 && a[3] === 255, axis + ': ' + a);
    assert.ok(b[2] > 220 && b[0] < 35 && b[3] === 255, axis + ': ' + b);
  }
});

test('Literal backgrounds and alpha gradient stops stay independent of the default ink', async () => {
  const alpha = { background: { kind: 'linear-gradient', from: '#EE000080', to: 'transparent', direction: 'horizontal' } };
  const source = await render({ ...input, pageStyle: alpha });
  assert.match(svgGradient(source.svg)[0], /stop-color="#ee0000" stop-opacity="0\.5019607843137255"/);
  assert.match(svgGradient(source.svg)[0], /stop-color="#000000" stop-opacity="0"/);
  const literal = rendered((await render({ ...input, pageStyle: { background: 'transparent' } })).svg);
  assert.equal(pixel(literal, 2, 2)[3], 0);
  const opaque = rendered((await render({ ...input, pageStyle: { background: 'gold' } })).svg);
  assert.deepEqual(pixel(opaque, 2, 2), [255, 215, 0, 255]);
});

test('Sequence and Timing use the canvas page paint and physical tiles preserve a shared gradient', async () => {
  for (const name of ['sequence', 'timing']) {
    const model = JSON.parse(await readFile(new URL(`../examples/${name}.json`, import.meta.url), 'utf8'));
    const color = { ...model, pageStyle: page('horizontal') };
    assert.equal(svgGradient((await render(color)).svg)[1], svgGradient((await render(color, { renderer: 'excalidraw' })).svg)[1]);
  }
  const grid = { ...input, pageStyle: page('horizontal'), exportOptions: { pages: { columns: 2, rows: 1 } } };
  const left = rendered((await renderPage(grid, 1)).svg), right = rendered((await renderPage(grid, 2)).svg);
  const a = pixel(left, 10, 8), b = pixel(right, right.width - 10, 8);
  assert.ok(a[0] > a[2] && b[2] > b[0]);
});

test('CLI writes the actual TeX gradient sidecar before the inferred primary output', async () => {
  const directory = await mkdtemp(join(tmpdir(), 'inkstick-page-gradient-'));
  try {
    const output = join(directory, 'handoff.tex');
    const withFile = spawnSync(process.execPath, [cli, 'render', '-', '-o', output, '--renderer', 'excalidraw'], {
      input: JSON.stringify(input), encoding: 'utf8', maxBuffer: 6_000_000,
    });
    assert.equal(withFile.status, 0, withFile.stderr);
    const expected = await renderLatex(input, { renderer: 'excalidraw' });
    assert.ok(expected.assets.length > 0);
    assert.equal(await readFile(output, 'utf8'), expected.tex);
    assert.deepEqual((await readdir(directory)).sort(), ['handoff.tex', 'inkstick-assets']);
    for (const asset of expected.assets) assert.deepEqual(await readFile(join(directory, asset.path)), asset.data);
    const stdout = spawnSync(process.execPath, [cli, 'render', '-', '--format', 'latex'], { input: JSON.stringify(input), encoding: 'utf8' });
    assert.equal(stdout.status, 1);
    assert.equal(stdout.stdout, '');
    assert.match(stdout.stderr, /LaTeX with media assets needs -o PATH/);
  } finally { await rm(directory, { recursive: true, force: true }); }
});

test('Live MCP returns the exact relative PNG resources for an authored gradient page', async () => {
  const result = await client.callTool({ name: 'inkstick_render', arguments: {
    diagram: input, format: 'latex:nopreamble', renderer: 'excalidraw',
  } });
  assert.equal(result.isError ?? false, false);
  const resources = result.content.filter(item => item.type === 'resource').map(item => item.resource);
  const drawing = await renderLatex(input, { preamble: false, renderer: 'excalidraw' });
  assert.ok(drawing.assets.length > 0);
  assert.equal(Buffer.from(resources[0].blob, 'base64').toString(), drawing.tex);
  assert.deepEqual(result.structuredContent.latex.assets, drawing.assets.map(asset => asset.path));
  for (const [index, asset] of drawing.assets.entries()) {
    const resource = resources[index + 1];
    assert.ok(resource.uri.endsWith('/' + asset.path));
    assert.equal(resource.mimeType, 'image/png');
    assert.deepEqual(Buffer.from(resource.blob, 'base64'), asset.data);
  }
});
