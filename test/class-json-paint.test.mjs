import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, diagram, extractDiagramMetadata, parseText, render, renderSvg, renderText } from '@inkstick/core';

const example = await readFile(new URL('../examples/json-panel-paint.ink', import.meta.url), 'utf8');
const pattern = JSON.parse(await readFile(new URL('../examples/json-panel-pattern.json', import.meta.url), 'utf8'));
const xml = text => new DOMParser().parseFromString(text, 'image/svg+xml');
const all = (node, tag) => Array.from(node.getElementsByTagName(tag));
const panel = (document, id) => all(document, 'g').find(group => group.getAttribute('data-node') === id);
const compileColor = paint => parseText(`json Table ${paint} {"stock":7}`).nodes[0].style.background;

test('named, short and alpha background colors lower through the shared paint grammar', () => {
  assert.deepEqual(['#AliceBlue', '#abc', '#a', '#aabbcc80', '#transparent'].map(compileColor),
    ['aliceblue', '#aabbcc', '#aaaaaa', '#aabbcc80', 'transparent']);
});

test('all four gradient directions preserve color stops and authored origins', () => {
  for (const [separator, direction] of [['|', 'horizontal'], ['-', 'vertical'], ['/', 'diagonal-down'], ['\\', 'diagonal-up']]) {
    const source = `  json Table #red${separator}blue {"stock":7}`;
    const result = compileText(source);
    assert.equal(result.ok, true);
    assert.deepEqual(result.input.nodes[0].style.background, { kind: 'linear-gradient', from: 'red', to: 'blue', direction });
    assert.equal(result.sourceMap['nodes.0.style.background.from'].column, source.indexOf('red') + 1);
    assert.equal(result.sourceMap['nodes.0.style.background.to'].column, source.indexOf('blue') + 1);
  }
});

test('inline paint grammar distinguishes unsupported colors and malformed modifiers', () => {
  for (const [token, code, message, column] of [
    ['#unknownblue', 'text-unsupported', /color is not implemented/, 12],
    ['##blue', 'text-syntax', /border syntax/, 12],
    ['#blue;line:red', 'text-syntax', /semicolon paint/, 12],
    ['#red-#blue', 'text-syntax', /one leading #/, 17],
  ]) {
    const result = compileText(`json Table ${token} {"stock":7}`);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].code, code);
    assert.match(result.diagnostics[0].message, message);
    assert.deepEqual(result.diagnostics[0].location, { line: 1, column });
  }
});

test('both SVG styles paint literal backgrounds and gradient panel underlays', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const svg = await renderSvg(example, { renderer });
    const document = xml(svg);
    const plain = panel(document, 'Plan'), shaded = panel(document, 'Selected');
    assert.ok(all(plain, 'path').some(node => node.getAttribute('fill') === '#f0f8ff'));
    const gradient = all(document, 'linearGradient')[0];
    assert.equal(gradient.getAttribute('x1'), '0%');
    assert.equal(gradient.getAttribute('x2'), '100%');
    assert.deepEqual(all(gradient, 'stop').map(node => node.getAttribute('stop-color')), ['#add8e6', '#ffffe0']);
    assert.ok(all(shaded, 'path').some(node => node.getAttribute('fill') === `url(#${gradient.getAttribute('id')})`));
    assert.ok(all(shaded, 'path').some(node => node.getAttribute('stroke') !== 'none'));
    assert.ok(all(shaded, 'text').some(node => node.textContent === 'Lockers'));
  }
});

test('panel paint leaves data table dimensions and relationship endpoints unchanged', async () => {
  const model = parseText(example);
  const plain = { ...model, nodes: model.nodes.map(({ style, ...node }) => node) };
  const bounds = ({ layout }) => layout.nodes.map(({ x, y, width, height, headerHeight }) => ({ x, y, width, height, headerHeight }));
  for (const renderer of ['inkstick', 'excalidraw']) {
    const [without, withPaint] = await Promise.all([render(plain, { renderer }), render(model, { renderer })]);
    assert.deepEqual(bounds(withPaint), bounds(without));
    assert.deepEqual(withPaint.layout.edges, without.layout.edges);
  }
});

test('the builder and canonical inputs share seeded fill patterns', async () => {
  const data = pattern.nodes[0];
  const built = diagram('object', { title: pattern.title, seed: pattern.seed })
    .json(data.id, data.label, { stops: 4, status: 'Confirmed' }, { style: data.style });
  for (const renderer of ['inkstick', 'excalidraw']) {
    const svg = await renderSvg(built, { renderer });
    assert.equal(svg, await renderSvg(pattern, { renderer }));
    assert.match(svg, /<pattern /);
    assert.notEqual(svg, await renderSvg({ ...pattern, seed: pattern.seed + 1 }, { renderer }));
  }
});

test('an explicit none fill keeps the measured outline and printable terminal table', async () => {
  const node = pattern.nodes[0];
  const bare = { ...pattern, nodes: [{ ...node, style: { background: 'red', fill: 'none' } }] };
  const noPaint = panel(xml(await renderSvg(bare)), 'Manifest');
  assert.ok(all(noPaint, 'path').every(path => path.getAttribute('fill') === 'none'));
  assert.ok(all(noPaint, 'path').length >= 3);
  assert.equal((await renderText(bare, { format: 'utxt' })).text, (await renderText(pattern, { format: 'utxt' })).text);
});

test('CLI uses the same canonical colors and source geometry through standard input', async () => {
  const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
  const call = (...args) => execFileSync(process.execPath, [cli, ...args], { input: example, encoding: 'utf8' });
  const model = parseText(example);
  assert.deepEqual(JSON.parse(call('compile', '-')), model);
  assert.equal(call('render', '-', '--format', 'svg'), await renderSvg(model));
});

test('SVG metadata round trips each source paint independently of the renderer', async () => {
  const model = parseText(example);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const rendered = await renderSvg(example, { renderer, metadata: true });
    assert.deepEqual(extractDiagramMetadata(rendered).model.nodes.map(node => node.style), model.nodes.map(node => node.style));
  }
});

test('live MCP accepts the canonical paint and matches SDK rendering', async () => {
  const client = new Client({ name: 'caption-data-paint', version: '1.0.0' });
  const path = fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url));
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [path], stderr: 'pipe' }));
  try {
    const reply = await client.callTool({ name: 'inkstick_render', arguments: { diagram: pattern, format: 'svg' } });
    assert.equal(reply.isError, undefined, JSON.stringify(reply.structuredContent));
    const resource = reply.content.find(row => row.type === 'resource');
    assert.equal(Buffer.from(resource.resource.blob, 'base64').toString(), await renderSvg(pattern));
  } finally {
    await client.close();
  }
});
