import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { compileText, NodeNameIndex, render, rendererNames } from '@inkstick/core';

const source = readFileSync(new URL('../examples/source-unqualified-name-resolution.ink', import.meta.url), 'utf8');

test('repeated short endpoints prefer a local or root identity and retain the physical span', () => {
  const result = compileText(source + '\n');
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  const names = new NodeNameIndex(result.input.nodes);
  const root = names.find(['Queue'])[0];
  const intake = names.find(['Intake', 'Queue'])[0];
  const outbound = names.find(['Dispatch', 'Queue'])[0];
  assert.equal(new Set([root.id, intake.id, outbound.id]).size, 3);
  assert.deepEqual(result.input.edges.map(edge => edge.to), [intake.id, outbound.id, root.id]);
  const index = result.input.nodes.indexOf(root);
  for (const field of ['kind', 'label', 'qualifiedName']) {
    assert.deepEqual(result.sourceMap[`nodes.${index}.${field}`], { line: 14, column: 10 });
  }
  const repeated = compileText(source.replace('@enduml', 'Hold --> Queue\n@enduml'));
  assert.ok(repeated.ok, JSON.stringify(repeated.diagnostics));
  assert.equal(repeated.input.edges.at(-1).to, root.id);
});

test('a unique short name can resolve across scopes before another declaration reuses it', () => {
  const result = compileText(`namespace Intake {
  class Queue
}
namespace Dispatch {
  class Outbound
  Outbound --> Queue
  class Queue
  Outbound --> Queue
}`);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  const names = new NodeNameIndex(result.input.nodes);
  assert.deepEqual(result.input.edges.map(edge => edge.to), [
    names.find(['Intake', 'Queue'])[0].id,
    names.find(['Dispatch', 'Queue'])[0].id,
  ]);
});

for (const renderer of rendererNames) {
  test(renderer + ' draws separate queue endpoints', async () => {
    const { layout } = await render(source, { renderer });
    assert.equal(new Set(layout.edges.map(({ edge }) => edge.to)).size, 3);
    assert.equal(layout.nodes.filter(({ node }) => (node.label ?? node.id) === 'Queue').length, 3);
  });
}
