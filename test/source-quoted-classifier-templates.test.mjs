import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compileText, parseText, render, validate } from '@inkstick/core';

test('aliased headings separate quoted templates from display markup', async () => {
  const source = [
    'class "Shared <b>ledger</b><Key, Value>" as Ledger',
    'class Index as "Search index<Key>"',
    'class "Slash caption<Key/Value>" as Slash',
    'class "Exact name<Key>"',
    'Ledger ..> Index',
  ].join('\n');
  const model = parseText(source);
  assert.deepEqual(model.nodes.map(node => [node.label, node.templateParameters]), [
    ['Shared <b>ledger</b>', ['Key', 'Value']],
    ['Search index', ['Key']],
    ['Slash caption<Key/Value>', undefined],
    ['Exact name<Key>', undefined],
  ]);
  assert.deepEqual(model.edges.map(edge => [edge.from, edge.to]), [['Ledger', 'Index']]);
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg } = await render(source, { renderer });
    assert.match(svg, /data-template-owner="Ledger"/);
    assert.match(svg, /data-template-owner="Index"/);
    assert.ok(/<text[^>]+data-rich-run="true"[^>]*>ledger<\/text>/.test(svg), 'the heading retains a separate rich caption run');
  }
});

test('quoted template offsets cross escaped text and duplicate lists report the second opening', () => {
  const source = String.raw`  class "Dispatch \"catalog\"< Key,Value >" as Catalogue`;
  const compiled = compileText(source);
  assert.equal(compiled.ok, true, JSON.stringify(compiled.diagnostics));
  const node = compiled.input.nodes[0];
  assert.deepEqual([node.id, node.label, node.templateParameters, node.templateCaption], [
    'Catalogue', 'Dispatch "catalog"', ['Key', 'Value'], ' Key,Value ',
  ]);
  assert.equal(compiled.sourceMap['nodes.0.templateParameters.1'].column, source.indexOf('Value') + 1);
  assert.equal(compiled.sourceMap['nodes.0.templateCaption'].column, source.indexOf('<') + 2);
  const duplicate = 'class "Dispatch<Key>" as Catalogue<Value>';
  const invalid = validate(duplicate);
  assert.equal(invalid.ok, false);
  assert.equal(invalid.diagnostics[0].code, 'text-syntax');
  assert.deepEqual(invalid.diagnostics[0].location, { line: 1, column: duplicate.lastIndexOf('<') + 1 });
});

test('terminal rich display tokens remain in the heading beside an optional signature', async () => {
  const source = [
    'class "Ready <:not_a_catalogued_emoji:>" as Status',
    'class "Ready <#green:sunny:>" as Weather',
    'class "Ready <U+2600><Key>" as Schedule',
  ].join('\n');
  const model = parseText(source);
  assert.deepEqual(model.nodes.map(node => [node.label, node.templateParameters]), [
    ['Ready <:not_a_catalogued_emoji:>', undefined],
    ['Ready <#green:sunny:>', undefined],
    ['Ready <U+2600>', ['Key']],
  ]);
  const { svg } = await render(source);
  assert.equal(svg.includes('¿not_a_catalogued_emoji?'), true);
  assert.equal(svg.includes('data-template-owner="Status"'), false);
  assert.equal(svg.includes('data-template-owner="Schedule"'), true);
});
