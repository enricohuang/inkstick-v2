import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { after, before, test } from 'node:test';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { exportFormats, parseDiagram, renderPng, renderSvg, validate } from '@inkstick/core';

const source = await readFile(new URL('../examples/sequence.ink', import.meta.url), 'utf8');
const executable = fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url));
const client = new Client({ name: 'inkstick-stdio-controls', version: '1.0.0' });
const call = (name, args = {}) => client.callTool({ name: `inkstick_${name}`, arguments: args });

before(() => client.connect(new StdioClientTransport({ command: process.execPath, args: [executable], stderr: 'pipe' })));
after(() => client.close());

test('the live MCP server exposes the diagram notation and input schema', async () => {
  const { tools } = await client.listTools();
  assert.deepEqual(tools.map(tool => tool.name).sort(), [
    'inkstick_check_freshness', 'inkstick_decode', 'inkstick_encode', 'inkstick_extract', 'inkstick_notations', 'inkstick_render', 'inkstick_schema', 'inkstick_semantic_author', 'inkstick_semantic_inspect', 'inkstick_semantic_render', 'inkstick_semantic_xmi_export',
    'inkstick_semantic_xmi_import', 'inkstick_validate',
  ]);
  const notations = (await call('notations')).structuredContent;
  assert.deepEqual(notations.nativeSemantics.implementedMetadataReleases, ['2.3', '2.4', '2.5', '2.5.1']);
  assert.deepEqual(notations.nativeSemantics.implementedSemanticFacetReleases, ['2.5', '2.5.1']);
  assert.deepEqual(notations.types, ['class', 'object', 'component', 'composite-structure', 'package', 'deployment', 'use-case', 'profile', 'activity', 'state', 'communication', 'interaction-overview', 'flowchart', 'sequence', 'timing']);
  assert.deepEqual(notations.exports.formats, exportFormats);
  const schema = (await call('schema')).structuredContent;
  const alternatives = schema.oneOf ?? schema.anyOf;
  assert.ok(alternatives.some(option => option.properties.type.const === 'sequence'));
});

test('live source notation discovery exposes resources and respects the selected Timing edition', async () => {
  const legacy = (await call('notations', { umlVersion: '1.5' })).structuredContent;
  const current = (await call('notations', { umlVersion: '2.5.1' })).structuredContent;
  assert.equal(legacy.timing, undefined);
  assert.deepEqual(current.timing.modes, ['robust', 'concise', 'rectangle', 'binary', 'clock', 'analog']);
  assert.deepEqual(current.timing.pointFields, ['track', 'at']);
  assert.deepEqual(current.commonNodes, ['note', 'group']);
  assert.deepEqual(current.commonEdges, ['annotation']);
  assert.equal(current.sequenceEmptyView.field, 'emptyView');
  assert.ok(current.document.fields.includes('notices'));
  assert.match(current.richText.images.loading, /preprocess\.images/);
  assert.equal(current.richText.subdiagrams.limits.depth, 8);
  assert.deepEqual(current.cliBatch.patterns, ['*', '?', '**']);
});

test('canonical model fields, native formats and output options are discoverable over stdio', async () => {
  const discovery = (await call('notations', { umlVersion: '2.5.1' })).structuredContent;
  assert.ok(discovery.graph.nodeFields.includes('qualifiedName'));
  assert.ok(discovery.graph.edgeFields.includes('implementationBinding'));
  assert.ok(discovery.graph.edgeStyleFields.includes('headGradient'));
  assert.deepEqual(discovery.graph.implementationBindings.kinds, ['deployment', 'implementation', 'residence']);
  assert.deepEqual(discovery.graph.namespaceLayout.values, ['nested', 'compact']);
  assert.ok(discovery.sequence.messageFields.includes('receiveAt'));
  assert.ok(discovery.sequence.participantFields.includes('headerUnderline'));
  assert.deepEqual(discovery.documentSets.entryFields, ['id', 'sourceId', 'outputName', 'sourcePage', 'diagram']);
  assert.ok(discovery.nativeSemantics.formats.includes('inkstick.uml-source-query'));
  assert.equal(discovery.exports.imageMap.units, 'PNG pixels');
});

test('MCP validation and render refusals retain physical source diagnostics', async () => {
  const bad = '  participant ';
  const { ok, diagnostics } = validate(bad);
  const checked = await call('validate', { diagram: bad });
  assert.deepEqual(checked.structuredContent, { ok, diagnostics });
  const refused = await call('render', { diagram: bad, format: 'svg' });
  assert.equal(refused.isError, true);
  assert.deepEqual(refused.structuredContent, { ok, diagnostics });
});

test('the stdio SVG resource and PNG image match the SDK scene', async () => {
  const diagram = parseDiagram(source);
  const svg = await call('render', { diagram: source, format: 'svg', renderer: 'excalidraw' });
  assert.deepEqual(svg.structuredContent.model, diagram);
  assert.equal(svg.content[1].type, 'resource');
  assert.equal(Buffer.from(svg.content[1].resource.blob, 'base64').toString(), await renderSvg(source, { renderer: 'excalidraw' }));
  const png = await call('render', { diagram, scale: 2 });
  assert.equal(png.structuredContent.width, 904);
  assert.equal(png.content[1].type, 'image');
  assert.deepEqual(Buffer.from(png.content[1].data, 'base64'), await renderPng(source, { scale: 2 }));
});
