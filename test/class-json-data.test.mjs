import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { DOMParser } from '@xmldom/xmldom';
import {
  diagram, extractDiagramMetadata, jsonData, JsonDataSchema, jsonDataText,
  parseModel, render, renderSvg, renderText, svgToPng, validateModel,
} from '@inkstick/core';

const exampleUrl = new URL('../examples/class-json-data.json', import.meta.url);
const example = JSON.parse(await readFile(exampleUrl, 'utf8'));
const manifest = example.nodes[1];
const document = svg => new DOMParser().parseFromString(svg, 'image/svg+xml');
const groups = (svg, attr, value) => Array.from(document(svg).getElementsByTagName('g'))
  .filter(group => group.getAttribute(attr) === value);
const visible = group => Array.from(group.getElementsByTagName('text'), child => child.textContent);

test('ordered canonical data retains duplicate names, empty values and RFC number spelling', () => {
  const model = parseModel(example);
  assert.deepEqual(model.nodes[1].jsonData, manifest.jsonData);
  assert.deepEqual(JsonDataSchema.parse(manifest.jsonData), manifest.jsonData);
  assert.equal(jsonDataText(model.nodes[1].jsonData),
    '{"route": "West", "route": "North", "batch": 90071992547409937, "labels": ["First\\nDock", true, null]}');
  for (const spelling of ['-0', '1e999', '2.50E-17', '90071992547409937']) {
    const value = JsonDataSchema.parse({ type: 'number', value: spelling });
    assert.equal(jsonDataText(value), spelling);
  }
  for (const spelling of ['01', '+1', 'NaN', 'Infinity', '1e', ' 1']) {
    assert.equal(JsonDataSchema.safeParse({ type: 'number', value: spelling }).success, false);
  }
});

test('the builder converts JSON values into the same graph nodes as canonical input', () => {
  const source = { stop: ['Gate', true, -0], at: null };
  const node = { id: 'Manifest', label: 'Manifest', kind: 'object', objectNotation: 'json', jsonData: jsonData(source) };
  const model = diagram('object').json('Manifest', 'Manifest', source).build();
  assert.deepEqual(model, parseModel({ type: 'object', nodes: [node] }));
  assert.equal(jsonDataText(node.jsonData), '{"stop": ["Gate", true, -0], "at": null}');
  assert.deepEqual(diagram('class').json('Blank').build().nodes[0].jsonData, { type: 'null' });
});

test('ordinary value conversion handles own property names and rejects non-JSON inputs', () => {
  const plain = Object.create(null);
  plain.__proto__ = 'own';
  plain.constructor = { safely: true };
  assert.equal(jsonDataText(jsonData(plain)), '{"__proto__": "own", "constructor": {"safely": true}}');
  const cyclic = {};
  cyclic.self = cyclic;
  for (const value of [cyclic, new Date(), new Map(), [undefined], { forbidden: () => 1 }, Infinity, NaN]) {
    assert.throws(() => jsonData(value), /acyclic JSON value/);
  }
});

test('canonical owner and member validation keeps presentation separate from UML members', () => {
  for (const [type, node, code, path] of [
    ['class', { ...manifest, objectNotation: undefined }, 'json-data-owner', 'nodes.0.jsonData'],
    ['class', { ...manifest, jsonData: undefined }, 'json-data-required', 'nodes.0.jsonData'],
    ['class', { ...manifest, kind: 'class' }, 'map-owner', 'nodes.0.objectNotation'],
    ['class', { ...manifest, body: ['forbidden slot'] }, 'json-data-body', 'nodes.0'],
    ['communication', manifest, 'map-owner', 'nodes.0.objectNotation'],
  ]) {
    const result = validateModel({ type, nodes: [node] });
    assert.equal(result.ok, false);
    assert.ok(result.diagnostics.some(row => row.code === code && row.path === path));
  }
  const nested = validateModel({ type: 'class', nodes: [manifest, { id: 'Child', kind: 'class', parent: 'Manifest' }] });
  assert.equal(nested.ok, false);
  assert.ok(nested.diagnostics.some(row => row.code === 'json-data-body' && row.path === 'nodes.0'));
});

test('direct canonical input reports cycles and data limits before recursive schema parsing', () => {
  const inspect = jsonData => validateModel({ type: 'class', nodes: [{ ...manifest, jsonData }] }).diagnostics[0];
  const cyclic = { type: 'array', items: [] };
  cyclic.items.push(cyclic);
  const issue = inspect(cyclic);
  assert.equal(issue.code, 'json-data-limit');
  assert.equal(issue.path, 'nodes.0.jsonData.items.0');
  assert.match(issue.message, /cycle/);
  let nested = { type: 'null' };
  for (let depth = 0; depth <= 40; depth++) nested = { type: 'array', items: [nested] };
  assert.match(inspect(nested).message, /40 levels/);
  assert.match(inspect({ type: 'array', items: Array(25_000).fill({ type: 'null' }) }).message, /25000 values/);
});

test('the published versioned schema carries a recursive, bounded JSON definition', async () => {
  const schema = JSON.parse(await readFile(new URL('../schema/diagram-v1.json', import.meta.url), 'utf8'));
  const variants = schema.$defs.JsonData.oneOf;
  const array = variants.find(row => row.properties.type.const === 'array');
  const object = variants.find(row => row.properties.type.const === 'object');
  assert.equal(array.properties.items.items.$ref, '#/$defs/JsonData');
  assert.equal(array.properties.items.maxItems, 25_000);
  assert.equal(object.properties.entries.items.properties.key.maxLength, 8000);
});

test('both SVG backends use nested table measurements and whole-node attachment geometry', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const result = await render(example, { renderer });
    const node = result.layout.nodes.find(row => row.node.id === 'Manifest');
    const table = node.jsonTable;
    const right = result.layout.edges[0].points.at(-1);
    assert.deepEqual(table.rows.map(row => row.key), ['route', 'route', 'batch', 'labels']);
    assert.equal(node.height, node.headerHeight + table.height);
    assert.equal(table.rows[3].height, table.rows[3].value.height);
    assert.equal(table.height, table.rows.reduce((height, row) => height + row.height, 0));
    assert.equal(right.x, node.x);
    assert.ok(right.y > node.y && right.y < node.y + node.height);
    const body = groups(result.svg, 'data-object-notation', 'json')[0];
    assert.equal(body.getAttribute('aria-label'), jsonDataText(manifest.jsonData));
    assert.deepEqual(visible(body), ['route', 'West', 'route', 'North', 'batch', '90071992547409937', 'labels', 'First', 'Dock', 'true', 'null']);
    assert.equal(groups(result.svg, 'data-json-path', 'root/3/2').length, 1);
  }
});

test('JSON headings are ordinary captions and empty arrays still leave a measured node', async () => {
  const data = { type: 'array', items: [] };
  const input = { type: 'object', nodes: [{ ...manifest, jsonData: data }, { id: 'Other', kind: 'object', label: 'Instance' }] };
  const { svg, layout } = await render(input);
  assert.equal(layout.nodes[0].jsonTable.height, 0);
  assert.ok(layout.nodes[0].height > 0);
  const names = Array.from(document(svg).getElementsByTagName('text'));
  assert.equal(names.find(row => row.textContent === 'Request data').getAttribute('text-decoration'), null);
  assert.equal(names.find(row => row.textContent === 'Instance').getAttribute('text-decoration'), 'underline');
});

test('table text is measured and drawn with the diagram’s declared text format', async () => {
  const node = { ...manifest, jsonData: jsonData({ '**lane**': '**Dock**', span: '<size:35>Open</size>\nNext' }) };
  for (const renderer of ['inkstick', 'excalidraw']) {
    const formatted = await render({ type: 'object', textFormat: 'creole', nodes: [node] }, { renderer });
    const literal = await render({ type: 'object', textFormat: 'plain', nodes: [node] }, { renderer });
    assert.ok(visible(groups(formatted.svg, 'data-object-notation', 'json')[0]).includes('Dock'));
    assert.ok(visible(groups(literal.svg, 'data-object-notation', 'json')[0]).includes('**Dock**'));
    assert.ok(formatted.layout.nodes[0].jsonTable.rows[1].height > literal.layout.nodes[0].jsonTable.rows[1].height);
    assert.deepEqual(extractDiagramMetadata(await renderSvg({ type: 'object', textFormat: 'creole', nodes: [node] },
      { renderer, metadata: true })).model.nodes[0].jsonData, node.jsonData);
  }
});

test('seeded image metadata and terminal output retain the original table', async () => {
  const svg = await renderSvg(example, { metadata: true });
  assert.equal(svg, await renderSvg(parseModel(example), { metadata: true }));
  assert.notEqual(svg, await renderSvg({ ...example, seed: 17 }, { metadata: true }));
  assert.deepEqual(extractDiagramMetadata(await svgToPng(svg)).model.nodes[1].jsonData, manifest.jsonData);
  for (const format of ['atxt', 'utxt']) {
    const projected = await renderText(example, { format });
    assert.match(projected.text, /90071992547409937/);
    assert.equal(projected.text.match(/route/g).length, 2);
    assert.deepEqual(projected.model.nodes[1].jsonData, manifest.jsonData);
  }
});

test('the runnable canonical example produces the same SVG through CLI and SDK', async () => {
  const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
  const svg = execFileSync(process.execPath, [cli, 'render', '-', '--format', 'svg'],
    { input: JSON.stringify(example), encoding: 'utf8' });
  assert.equal(svg, await renderSvg(example));
});

test('live MCP renders the current canonical JSON tree', async () => {
  const client = new Client({ name: 'canonical-json-data', version: '1.0.0' });
  const path = fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url));
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [path], stderr: 'pipe' }));
  try {
    const rendered = await client.callTool({ name: 'inkstick_render', arguments: { diagram: example, format: 'svg', metadata: true } });
    assert.equal(rendered.isError, undefined, JSON.stringify(rendered.structuredContent));
    const resource = rendered.content.find(row => row.type === 'resource');
    const svg = Buffer.from(resource.resource.blob, 'base64').toString();
    assert.equal(svg, await renderSvg(example, { metadata: true }));
    assert.deepEqual(rendered.structuredContent.model.nodes[1].jsonData, manifest.jsonData);
  } finally {
    await client.close();
  }
});
