import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DiagramError, parseDiagram, validateModel } from '@inkstick/core';

const input = JSON.parse(await readFile(new URL('../examples/class.json', import.meta.url), 'utf8'));

test('Class JSON applies v1 defaults without changing relationship endpoints', () => {
  const result = parseDiagram(input);
  assert.deepEqual(result, {
    version: 1, umlVersion: '2.5.1', title: '', description: '',
    textFormat: 'plain', titleAlignment: 'center', theme: 'paper', seed: 23,
    type: 'class',
    nodes: input.nodes.map(node => ({ ...node, attributes: [], operations: [], body: [], constraints: [], ports: [] })),
    edges: input.edges, spacing: 64,
  });
  assert.deepEqual(parseDiagram(JSON.parse(JSON.stringify(result))), result);
});

test('an unresolved relationship endpoint reports its canonical location', () => {
  const invalid = { ...input, edges: [{ ...input.edges[0], to: 'Missing' }] };
  const expected = [{
    severity: 'error', code: 'unknown-endpoint', path: 'edges.0.to',
    message: 'Unknown node "Missing".', hint: 'Declare the node before rendering.',
  }];
  assert.deepEqual(validateModel(invalid).diagnostics, expected);
  assert.throws(() => parseDiagram(invalid), error => {
    assert.ok(error instanceof DiagramError);
    assert.deepEqual(error.diagnostics, expected);
    return true;
  });
});

test('unknown JSON format versions are refused', () => {
  const { ok, diagnostics } = validateModel({ ...input, version: 2 });
  assert.equal(ok, false);
  assert.deepEqual(diagnostics.map(({ code, path }) => [code, path]), [['schema', 'version']]);
});

test('duplicate node identities and cyclic generalizations are diagnosed', () => {
  assert.equal(validateModel({ ...input, nodes: [input.nodes[0], input.nodes[0]] }).diagnostics[0].code, 'duplicate-id');
  const cycle = {
    ...input,
    edges: [...input.edges, { from: 'Entry', to: 'Article', kind: 'generalization' }],
  };
  assert.deepEqual(validateModel(cycle).diagnostics.map(({ code }) => code), ['generalization-cycle']);
  assert.equal(validateModel({ type: 'class', nodes: [] }).diagnostics[0].code, 'empty-diagram');
  assert.equal(validateModel({ type: 'class', nodes: [], emptyView: true }).ok, true);
});

test('the published input schema declares v1 Class input and default spacing', async () => {
  const schema = JSON.parse(await readFile(new URL('../schema/diagram-v1.json', import.meta.url), 'utf8'));
  const graph = (schema.oneOf ?? schema.anyOf).find(option => option.properties.type.enum?.includes('class'));
  assert.equal(graph.properties.version.const, 1);
  assert.deepEqual(graph.properties.type.enum, ['class', 'object', 'component', 'composite-structure', 'package', 'deployment', 'use-case', 'profile', 'activity', 'state', 'communication', 'interaction-overview', 'flowchart']);
  assert.equal(graph.properties.spacing.default, 64);
  assert.equal(graph.additionalProperties, false);
});
