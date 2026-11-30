import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseText, render, validate } from '@inkstick/core';

test('compact signatures retain nested display parameters and canonical member relationships', async () => {
  const source = await readFile(new URL('../examples/source-classifier-templates.ink', import.meta.url), 'utf8');
  const model = parseText(source);
  const [ledger] = model.nodes;
  assert.equal(ledger.id, 'Ledger');
  assert.deepEqual(ledger.templateParameters, ['Key', 'Index<Receipt, Day>']);
  assert.equal(ledger.templateCaption, undefined);
  assert.deepEqual(model.edges.map(edge => [edge.from, edge.fromMember, edge.to, edge.toMember]),
    [['Ledger', 'reference', 'Archive', 'reference']]);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg, layout } = await render(source, { renderer });
    assert.match(svg, /data-template-owner="Ledger"/);
    const owner = layout.nodes.find(node => node.node.id === 'Ledger');
    assert.ok(layout.edges[0].points[0].y > owner.y + owner.template.height);
    assert.equal((await render(model, { renderer })).svg, svg);
  }
});

test('templates following aliases retain physical columns and diagnose malformed groups', () => {
  const declaration = '  class "Dispatch catalog" as Catalogue< Key,Value > <<storage>>';
  const compiled = compileText(declaration);
  assert.equal(compiled.ok, true, JSON.stringify(compiled.diagnostics));
  const node = compiled.input.nodes[0];
  assert.deepEqual([node.id, node.label, node.templateParameters, node.templateCaption, node.stereotype],
    ['Catalogue', 'Dispatch catalog', ['Key', 'Value'], ' Key,Value ', 'storage']);
  const opening = declaration.indexOf('<');
  assert.deepEqual(compiled.sourceMap['nodes.0.templateParameters'], { line: 1, column: opening + 1 });
  assert.deepEqual(compiled.sourceMap['nodes.0.templateParameters.1'], { line: 1, column: declaration.indexOf('Value') + 1 });
  assert.deepEqual(compiled.sourceMap['nodes.0.templateCaption'], { line: 1, column: opening + 2 });
  const replaced = compileText('class Ledger<Key, Value>\nclass Ledger<Receipt>');
  assert.deepEqual(replaced.input.nodes[0].templateParameters, ['Receipt']);
  assert.equal(replaced.sourceMap['nodes.0.templateParameters.1'], undefined);
  for (const source of ['class Catalogue<>', 'class Catalogue<Index<Key, Value>']) {
    const invalid = validate(source);
    assert.equal(invalid.ok, false);
    assert.equal(invalid.diagnostics[0].code, 'text-syntax');
    assert.deepEqual(invalid.diagnostics[0].location, { line: 1, column: source.indexOf('<') + 1 });
    assert.ok(invalid.diagnostics[0].hint);
  }
});
