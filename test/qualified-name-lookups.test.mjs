import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { NodeNameIndex, nodeQualifiedName, QualifiedNameSchema, validate } from '@inkstick/core';

const example = fileURLToPath(new URL('../examples/qualified-name-lookups.mjs', import.meta.url));

test('the qualified name example resolves exact and ambiguous short names', async () => {
  const { stdout } = await promisify(execFile)(process.execPath, [example]);
  assert.deepEqual(JSON.parse(stdout), {
    exact: { id: 'DispatchQueue', path: ['Dispatch', 'Queue'] },
    shortCandidates: ['DispatchQueue', 'ReturnsQueue'],
  });
});

test('lookup compares the authored segments and distinguishes display labels', () => {
  const nodes = [
    { id: 'First', kind: 'class', qualifiedName: ['Region.West', 'Desk'] },
    { id: 'Second', kind: 'class', qualifiedName: ['Region', 'West.Desk'] },
    { id: 'Plain', kind: 'class', label: 'Visible caption' },
  ];
  const names = new NodeNameIndex(nodes);
  assert.deepEqual(names.find(['Region.West', 'Desk']), [nodes[0]]);
  assert.deepEqual(names.find(['Region', 'West.Desk']), [nodes[1]]);
  assert.deepEqual(names.findShort('desk'), []);
  assert.deepEqual(names.find(['Visible caption']), []);
  assert.deepEqual(nodeQualifiedName(nodes[2]), ['Plain']);
  assert.equal(QualifiedNameSchema.safeParse([' ']).success, false);
});

test('distinct IDs sharing a canonical name report the later node path', () => {
  const result = validate({ version: 1, type: 'class', nodes: [
    { id: 'Dispatch', kind: 'class' },
    { id: 'DispatchAlias', kind: 'class', qualifiedName: ['Dispatch'] },
  ] });
  assert.equal(result.ok, false);
  assert.deepEqual(result.diagnostics.map(({ code, path }) => [code, path]),
    [['duplicate-qualified-name', 'nodes.1.qualifiedName']]);
});
