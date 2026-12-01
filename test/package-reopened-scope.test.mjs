import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseText, render, rendererNames, textCapabilities } from '@inkstick/core';

const source = await readFile(new URL('../examples/package-reopened-scope.ink', import.meta.url), 'utf8');

test('a later braced Package preserves its identity and owns new children', async () => {
  const model = parseText(source);
  const scope = model.nodes.find(node => node.id === 'Review');
  assert.deepEqual([scope.kind, scope.label, scope.style.packageStyle, scope.stereotype],
    ['package', 'Intake review', 'node', 'service']);
  assert.deepEqual(scope.attributes, []);
  assert.deepEqual(model.nodes.find(node => node.id === 'Ledger').qualifiedName, ['Review', 'Ledger']);
  assert.equal(model.edges[0].from, 'Review');
  assert.equal(model.nodes.find(node => node.kind === 'note').attachment.of, 'Review');
  const compiled = compileText(source);
  const index = compiled.input.nodes.findIndex(node => node.id === 'Review');
  assert.equal(compiled.sourceMap[`nodes.${index}.label`].line, 2);
  assert.ok(!Object.keys(compiled.sourceMap).some(key => key.startsWith(`nodes.${index}.attributes`)));
  assert.match(textCapabilities.packagePromotions.source, /Package or Namespace/);
  for (const renderer of rendererNames) {
    const result = await render(model, { renderer });
    assert.match(result.svg, /Intake review/);
    assert.doesNotMatch(result.svg, /obsoleteCode|Updated label/);
  }
});

test('braced promotion clears prior passive JSON and preserves structural silhouettes', () => {
  const json = compileText('json Review {"old": true}\npackage Review {\n  class Item\n}');
  assert.ok(json.ok, JSON.stringify(json.diagnostics));
  assert.equal(json.diagnostics[0].code, 'text-native-render-failure');
  assert.equal(json.input.nodes[0].jsonData, undefined);
  const scope = parseText('allowmixing\nclass Audit\ncomponent "Review desk" as Review {\n  class Earlier\n}\npackage Review {\n  class Item\n}');
  assert.deepEqual(scope.nodes.filter(node => node.parent === 'Review').map(node => node.id), ['Earlier', 'Item']);
  assert.equal(scope.nodes.find(node => node.id === 'Review').kind, 'component');
  assert.equal(parseText('class Review\npackage Review {}').type, 'package');
});
