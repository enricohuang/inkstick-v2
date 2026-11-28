import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/client';
import { StdioClientTransport } from '@modelcontextprotocol/client/stdio';
import { compileDocumentSet, compileText, parseText, renderSvg, validate } from '@inkstick/core';

const example = await readFile(new URL('../examples/class-json-source.ink', import.meta.url), 'utf8');

test('compact data lowers to an ordered JSON object without coercing exact numbers', () => {
  const model = parseText(example);
  const node = model.nodes[1];
  assert.equal(model.type, 'class');
  assert.equal(node.kind, 'object');
  assert.equal(node.objectNotation, 'json');
  assert.equal(node.label, 'Request envelope');
  assert.equal(node.stereotype, 'trace');
  assert.deepEqual(node.jsonData, { type: 'object', entries: [
    { key: 'region', value: { type: 'string', value: 'north' } },
    { key: 'region', value: { type: 'string', value: 'west' } },
    { key: 'cycle', value: { type: 'number', value: '1e999' } },
    { key: 'settings', value: { type: 'object', entries: [
      { key: 'labels', value: { type: 'array', items: [
        { type: 'string', value: 'Prep\nDock' }, { type: 'boolean', value: true }, { type: 'null' },
      ] } },
    ] } },
  ] });
});

test('a standalone data view admits one-line array and scalar roots and selects their source family', () => {
  for (const [data, treeType] of [['[]', 'array'], ['"dock"', 'string'], ['-0', 'number'], ['false', 'boolean'], ['null', 'null']]) {
    const model = parseText(`json Payload ${data}`);
    assert.equal(model.type, treeType === 'array' ? 'class' : 'object');
    assert.equal(model.nodes[0].jsonData.type, treeType);
  }
  const multiline = parseText('json Empty {\n\n}');
  assert.deepEqual(multiline.nodes[0].jsonData, { type: 'object', entries: [] });
});

test('nested declarations and qualified names introduce the expected package owners', () => {
  const qualified = parseText('json Depot.Morning.Manifest {"shift":"day"}');
  assert.deepEqual(qualified.nodes.map(node => [node.id, node.parent]), [
    ['Depot', undefined], ['Morning', 'Depot'], ['Manifest', 'Morning'],
  ]);
  assert.deepEqual(qualified.nodes[2].qualifiedName, ['Depot', 'Morning', 'Manifest']);
  const explicit = parseText('package Depot {\n  json Manifest {"shift":"day"}\n}\nclass Desk\nDesk --> Manifest');
  assert.equal(explicit.nodes[1].parent, 'Depot');
  assert.deepEqual(explicit.nodes[1].qualifiedName, ['Depot', 'Manifest']);
  assert.equal(explicit.edges[0].to, 'Manifest');
});

test('an inferred endpoint can become a data node and member selectors connect to the panel', () => {
  const result = compileText('Desk --> Manifest::missing\njson Manifest {"route":"West"}\nManifest::route --> Desk');
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  assert.deepEqual(result.input.nodes.map(node => [node.id, node.kind]), [['Manifest', 'object'], ['Desk', 'class']]);
  assert.deepEqual(result.input.edges.map(edge => [edge.from, edge.to, edge.fromEntry, edge.toEntry]), [
    ['Desk', 'Manifest', undefined, undefined], ['Manifest', 'Desk', undefined, undefined],
  ]);
  assert.deepEqual(result.sourceMap['nodes.0'], { line: 2, column: 1 });
  assert.deepEqual(result.sourceMap['edges.0.to'], { line: 1, column: 10 });
});

test('repeated explicit identities fail at the later name in both directions', () => {
  for (const [lines, previous, column] of [
    ['json Data {"a":1}\njson Data {"a":2}', 'json', 6],
    ['object Data\njson Data {"a":2}', 'object', 6],
    ['json Data {"a":1}\n  class Data', 'json', 9],
  ]) {
    const result = compileText(lines);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].message, `This declaration cannot replace the earlier ${previous} identity of "Data".`);
    assert.deepEqual(result.diagnostics[0].location, { line: 2, column });
  }
});

test('malformed roots, missing aliases and unexpected trailing source report physical origins', () => {
  for (const [source, column, message] of [
    ['json Data {}', 11, /one-line empty object/],
    ['json Data [\n2\n]', 11, /stay on the declaration line/],
    ['json Data', 10, /begin on the declaration line/],
    ['json "Display" {"k":1}', 6, /requires an unquoted alias/],
    ['json Data null class Next', 15, /Unexpected text after JSON data/],
  ]) {
    const result = compileText(source);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].code, 'text-syntax');
    assert.match(result.diagnostics[0].message, message);
    assert.deepEqual(result.diagnostics[0].location, { line: 1, column });
  }
});

test('included JSON grammar errors point back into the physical module', () => {
  const lines = ['json Data {', '   "route": [1,]', '}'];
  const result = compileText('!include change.ink\nclass Desk', {
    sourceName: 'deposit.ink', include: () => ({ id: 'change.ink', source: lines.join('\n') }),
  });
  assert.equal(result.ok, false);
  const issue = result.diagnostics[0];
  assert.match(issue.message, /trailing commas/);
  assert.equal(issue.sourceLine, lines[1]);
  assert.deepEqual(issue.location, {
    file: 'change.ink', line: 2, column: lines[1].indexOf(']') + 1,
    expansionTrace: [{ line: 1, column: 1, file: 'deposit.ink' }],
  });
});

test('escaped JSON string captions map the decoded error to its authored UTF-16 column', () => {
  const row = '  "label": "before\\n\\u003cfont color>Broken"';
  const lines = ['@startuml', 'class Desk', 'json Data {', row, '}', '@enduml'];
  const source = lines.join('\n');
  const compiled = compileText(source);
  const value = 'nodes.1.jsonData.entries.0.value.value';
  assert.equal(compiled.sourceMap[`${value}.$display.1`].displayColumns[0], row.indexOf('\\u003c') + 1);
  const result = validate(source);
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].path, value);
  assert.deepEqual(result.diagnostics[0].location, { line: 4, column: row.indexOf('\\u003c') + 1 });
});

test('document selection skips quoted nested text and real newpage separates two panels', () => {
  const input = 'json Data {\n "nested": {"text":"} newpage"},\n "role":"legend"\n}\nnewpage\njson Later ["open"]';
  const result = compileDocumentSet(input);
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  assert.deepEqual(result.input.documents.map(entry => entry.diagram.nodes[0].id), ['Data', 'Later']);
});

test('a preprocessed edited object can supply the ordered data for a source panel', () => {
  const source = '!$draft = {"lane":"East"}\n!$other = %json_add($draft,"lane","West")\njson Routes $other';
  const model = parseText(source);
  assert.deepEqual(model.nodes[0].jsonData.entries.map(entry => [entry.key, entry.value.value]), [
    ['lane', 'East'], ['lane', 'West'],
  ]);
  assert.equal(parseText('json -> Depot : Send').type, 'sequence');
});

test('CLI and both SVG backends agree on the runnable compact source', async () => {
  const cli = fileURLToPath(new URL('../dist/cli.js', import.meta.url));
  const model = parseText(example);
  assert.deepEqual(JSON.parse(execFileSync(process.execPath, [cli, 'compile', '-'], { input: example })), model);
  for (const renderer of ['inkstick', 'excalidraw']) {
    assert.equal(await renderSvg(example, { renderer }), await renderSvg(model, { renderer }));
  }
});

test('live MCP parses nested rows in the compact source', async () => {
  const client = new Client({ name: 'compact-json-table', version: '1.0.0' });
  const path = fileURLToPath(new URL('../dist/mcp-cli.js', import.meta.url));
  await client.connect(new StdioClientTransport({ command: process.execPath, args: [path], stderr: 'pipe' }));
  try {
    const reply = await client.callTool({ name: 'inkstick_render', arguments: { diagram: example, format: 'svg' } });
    assert.equal(reply.isError, undefined, JSON.stringify(reply.structuredContent));
    assert.deepEqual(reply.structuredContent.model, parseText(example));
  } finally {
    await client.close();
  }
});
