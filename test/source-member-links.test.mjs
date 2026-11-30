import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileTextAsync, createMemoryIncludeResolver, parseText, render, validate } from '@inkstick/core';

test('compact member links preserve both owner identities and quoted method signatures', async () => {
  const source = await readFile(new URL('../examples/source-member-links.ink', import.meta.url), 'utf8');
  const model = parseText(source);
  assert.deepEqual(model.nodes.map(node => [node.id, node.label, node.qualifiedName]), [
    ['Order', undefined, undefined], ['Invoice', undefined, undefined],
  ]);
  assert.deepEqual(model.edges.map(edge => [edge.from, edge.to, edge.kind, edge.fromMember, edge.toMember]), [
    ['Order', 'Invoice', 'directed-association', 'id', 'orderId'],
    ['Order', 'Invoice', 'dependency', 'submit()', 'record()'],
  ]);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const result = await render(source, { renderer });
    assert.equal(result.svg, (await render(model, { renderer })).svg);
    assert.match(result.svg, /Order::submit\(\).*Invoice::record\(\)/);
  }
});

test('compact member selectors lower after declarations and preserve reversed include spans', async () => {
  const include = createMemoryIncludeResolver({
    'links.iuml': '  Order::id <-- Invoice::orderId\nOrder : id\nInvoice : orderId',
  });
  const result = await compileTextAsync('class Order\nclass Invoice\n!include links.iuml', { include });
  assert.equal(result.ok, true, JSON.stringify(result.diagnostics));
  const [edge] = result.input.edges;
  assert.deepEqual([edge.from, edge.to, edge.fromMember, edge.toMember], ['Invoice', 'Order', 'orderId', 'id']);
  const first = result.sourceMap['edges.0.fromMember'], second = result.sourceMap['edges.0.toMember'];
  assert.deepEqual([first.file, first.line, first.column], ['links.iuml', 1, 26]);
  assert.deepEqual([second.file, second.line, second.column], ['links.iuml', 1, 10]);

  const missing = validate('class Order\nclass Invoice\nOrder::unknown --> Invoice');
  assert.equal(missing.ok, true);
  assert.equal(missing.diagram.edges[0].fromMember, undefined);
  assert.equal(missing.diagnostics[0].code, 'text-notation-noop');
  assert.deepEqual(missing.diagnostics[0].location, { line: 3, column: 8 });
  const literal = parseText('class Order::record\nclass Invoice\nOrder::record --> Invoice');
  assert.equal(literal.edges[0].from, literal.nodes[0].id);
  assert.equal(literal.edges[0].fromMember, undefined);
});
