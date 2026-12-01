import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, render, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/description-colon-captions.ink', import.meta.url), 'utf8');
const components = 'component Gate\ncomponent Store\n';

test('an unquoted double colon starts a Description caption at the second colon', () => {
  for (const prefix of ['', 'set namespaceSeparator ::\n', 'set namespaceSeparator .\n']) {
    const result = compileText(prefix + components + 'Gate --> Store::ready');
    assert.ok(result.ok, JSON.stringify(result.diagnostics));
    assert.deepEqual(result.input.nodes.map(node => node.id), ['Gate', 'Store']);
    const edge = result.input.edges[0];
    assert.deepEqual([edge.from, edge.to, edge.kind, edge.label], ['Gate', 'Store', 'dependency', ':ready']);
    assert.deepEqual(result.sourceMap['edges.0.label'], { line: prefix ? 4 : 3, column: 16 });
  }
});

test('an unquoted Description source with colons reports its original endpoint', () => {
  const result = compileText(components + 'Store::ready --> Gate');
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics.at(-1).message, 'An unquoted colon is not valid in a Description arrow source.');
  assert.deepEqual(result.diagnostics.at(-1).location, { line: 3, column: 1 });
});

test('Class member endpoints and already-delimited Description captions retain their meaning', async () => {
  const member = compileText('class Gate\nclass Store {\n+ready\n}\nGate --> Store::ready');
  assert.ok(member.ok, JSON.stringify(member.diagnostics));
  assert.equal(member.input.edges[0].toMember, 'ready');
  const quoted = compileText(components + 'Gate --> "Store" : Review::ready');
  assert.ok(quoted.ok, JSON.stringify(quoted.diagnostics));
  assert.equal(quoted.input.type, 'component');
  assert.deepEqual(quoted.input.edges.map(edge => [edge.to, edge.label]), [['Store', 'Review::ready']]);
  for (const renderer of rendererNames) {
    const view = await render(example, { renderer });
    assert.match(view.svg, />:ready<\/text>/);
    assert.match(view.svg, />verify::clear<\/text>/);
  }
});
