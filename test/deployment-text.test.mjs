import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, edgeNotation, parseText, render } from '@inkstick/core';

const fixture = await readFile(new URL('../examples/deployment.ink', import.meta.url), 'utf8');

test('unheaded Deployment text lowers nested execution environments and artifact scopes', async () => {
  const model = parseText(fixture);
  assert.equal(model.type, 'deployment');
  assert.deepEqual(model.nodes.slice(0, 4).map(({ kind, parent }) => [kind, parent]), [
    ['device', undefined], ['execution-environment', 'Edge'], ['artifact', 'Runtime'], ['artifact', 'Service'],
  ]);
  assert.deepEqual(model.nodes[3].qualifiedName, ['Edge', 'Runtime', 'Service', 'Manifest']);
  assert.deepEqual(model.edges.map(({ from, to, kind, label }) => [from, to, kind, label]), [
    ['Edge', 'Store', 'association', 'secure channel'], ['Migration', 'Store', 'dependency', '«deploy»'],
  ]);
  assert.match((await render(model)).svg, /&laquo;deploy&raquo;|«deploy»/);
});

test('directed and dotted Deployment shafts retain dependency meaning and physical endpoints', () => {
  const model = parseText('artifact Package\nnode Host\nHost <-- Package\nPackage .. Host\nPackage ..> Host');
  assert.deepEqual(model.edges.map(edge => [edge.from, edge.to, edge.kind, edgeNotation(edge).dashed]), [
    ['Package', 'Host', 'dependency', false], ['Package', 'Host', 'association', true], ['Package', 'Host', 'dependency', true],
  ]);
});

test('only the exact built-in qualifier lowers a Node to ExecutionEnvironment', () => {
  const result = compileText('node Runtime <<executionEnvironment>>\n  node Backup <<ExecutionEnvironment>>');
  assert.ok(result.ok);
  assert.deepEqual(result.input.nodes.map(node => [node.kind, node.stereotype]), [
    ['execution-environment', undefined], ['device', 'ExecutionEnvironment'],
  ]);
  assert.deepEqual(result.sourceMap['nodes.1.stereotype'], { line: 2, column: 17 });
});

test('quoted Deployment names and empty scopes preserve display and container intent', () => {
  const source = 'artifact "Configuration bundle" {}\nnode "Runtime host" as Runtime {}';
  const model = parseText(`diagram deployment\n${source}`);
  assert.equal(model.nodes[0].id, '_text_element_1');
  assert.deepEqual(model.nodes[0].qualifiedName, ['Configuration bundle']);
  assert.equal(model.nodes[1].label, 'Runtime host');
  assert.ok(model.nodes.every(node => node.container));
  const portable = compileText(source);
  assert.equal(portable.ok, false);
  assert.equal(portable.diagnostics[0].code, 'text-syntax');
  assert.deepEqual(portable.diagnostics[0].location, { line: 1, column: 33 });
});

test('compact Device block recovery reports the physical line', () => {
  const result = compileText('diagram deployment\n  node Edge {\n    artifact Job');
  assert.ok(result.ok);
  assert.equal(result.input.nodes[1].parent, 'Edge');
  assert.equal(result.diagnostics[0].code, 'text-implicit-close');
  assert.deepEqual(result.diagnostics[0].location, { line: 2, column: 3 });
});
