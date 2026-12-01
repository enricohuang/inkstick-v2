import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseText, render, rendererNames } from '@inkstick/core';

const source = await readFile(new URL('../examples/description-qualified-endpoints.ink', import.meta.url), 'utf8');

test('quoted Description paths distinguish boundary ports, groups and newly created endpoints', async () => {
  const model = parseText(source);
  assert.deepEqual(model.edges.map(edge => [edge.kind, edge.to]), [['view-connection', 'Crate.gate'], ['view-connection', 'Dock']]);
  assert.deepEqual(model.nodes.find(node => node.id === 'Dock').qualifiedName, ['North', 'Dock']);
  const collision = parseText(source.replace('"North::Dock"', '"Crate::gate"'));
  assert.deepEqual(collision.edges.map(edge => edge.to), ['Crate.gate', 'gate']);
  assert.deepEqual(collision.nodes.find(node => node.id === 'gate').qualifiedName, ['Crate', 'gate']);
  for (const renderer of rendererNames) {
    const result = await render(model, { renderer });
    assert.match(result.svg, /known reception/);
    assert.match(result.svg, /reserve reception/);
  }
});

test('a quoted alias is a whole Description path only under its active separator', () => {
  const base = 'component Cart\ncomponent Warehouse\n';
  const inactive = parseText(base + 'Cart --> "Warehouse::Vault"');
  assert.equal(inactive.edges[0].to, 'Warehouse');
  const exact = parseText(base + 'component "Warehouse::Vault" as Dock\nCart --> Dock');
  assert.equal(exact.nodes.find(node => node.id === 'Dock').label, 'Warehouse::Vault');
  const active = parseText('set separator ::\ncomponent Cart\ncomponent "North::Dock"\nCart --> "North::Dock"');
  assert.deepEqual(active.nodes.find(node => node.id === 'Dock').qualifiedName, ['North', 'Dock']);
  assert.equal(active.edges[0].to, 'Dock');
  const invalid = compileText('set separator ::\n' + base + 'Cart --> "North::::Vault"');
  assert.equal(invalid.ok, false);
  assert.deepEqual(invalid.diagnostics.at(-1).location, { line: 4, column: 10 });
  assert.equal(invalid.diagnostics.at(-1).message, 'A qualified name has an empty segment.');
});
