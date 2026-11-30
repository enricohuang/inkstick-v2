import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { compileText, NodeNameIndex, render, rendererNames } from '@inkstick/core';

const source = readFileSync(new URL('../examples/source-namespace-compaction-pragma.ink', import.meta.url), 'utf8');

test('the final separator joins compact captions while admitted paths keep their segments', () => {
  const result = compileText(source);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.namespaceLayout, 'compact');
  assert.equal(result.input.namespaceDisplaySeparator, '/');
  assert.deepEqual(result.sourceMap.namespaceLayout, { line: 6, column: 1 });
  assert.deepEqual(result.sourceMap.namespaceDisplaySeparator, { line: 7, column: 15 });
  const names = new NodeNameIndex(result.input.nodes);
  assert.equal(names.find(['Harbor', 'Receiving', 'Manifest'])[0].id, 'Manifest');
  assert.equal(result.input.nodes.filter(node => node.kind === 'package').length, 2);
});

test('a later pragma can restore nested layout and malformed values remain located', () => {
  const restored = compileText('!pragma useIntermediatePackages false\nclass Harbor.Receiving.Manifest\n!pragma useIntermediatePackages true');
  assert.ok(restored.ok, JSON.stringify(restored.diagnostics));
  assert.equal(restored.input.namespaceLayout, 'nested');
  assert.equal(restored.input.namespaceDisplaySeparator, undefined);
  const invalid = compileText('!pragma useIntermediatePackages maybe\nclass Harbor.Receiving.Manifest');
  assert.equal(invalid.ok, false);
  assert.equal(invalid.diagnostics[0].code, 'text-syntax');
  assert.deepEqual(invalid.diagnostics[0].location, { line: 1, column: 38 });
});

for (const renderer of rendererNames) {
  test(renderer + ' draws the joined Package caption with both original classifiers', async () => {
    const { svg, layout } = await render(source, { renderer });
    const frames = layout.nodes.filter(({ node }) => node.kind === 'package');
    assert.deepEqual(frames.map(({ node }) => [node.id, node.label]), [['Receiving', 'Harbor/Receiving']]);
    assert.ok(svg.includes('Harbor/Receiving'));
    assert.deepEqual(layout.edges.map(({ edge }) => [edge.from, edge.to]), [['Manifest', 'Gate']]);
  });
}
