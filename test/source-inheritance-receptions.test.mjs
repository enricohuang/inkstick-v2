import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, compileTextAsync, createMemoryIncludeResolver, render, validate } from '@inkstick/core';

test('classifier source lowers the written arrow preference without moving semantic ends', async () => {
  const source = await readFile(new URL('../examples/source-inheritance-receptions.ink', import.meta.url), 'utf8');
  const result = compileText(source);
  assert.equal(result.input.layoutOptions.groupInheritance, 2);
  assert.deepEqual(result.sourceMap['layoutOptions.groupInheritance'], { line: 2, column: 28 });
  assert.deepEqual(result.input.edges.map(({ from, to, kind, inheritanceGrouping }) => [from, to, kind, inheritanceGrouping]), [
    ['VanIntake', 'ParcelReceiver', 'realization', undefined],
    ['AirIntake', 'ParcelReceiver', 'realization', undefined],
    ['ManualIntake', 'ParcelReceiver', 'realization', 'separate'],
  ]);
  assert.deepEqual(result.sourceMap['edges.2.inheritanceGrouping'], { line: 9, column: 14 });
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { layout } = await render(result.input, { renderer });
    assert.deepEqual(layout.inheritanceGroups[0].members.map(member => member.edgeIndex), [0, 1]);
  }
  const turned = compileText('skinparam groupInheritance 2\nclass Reader\nclass Parent\nReader -u-|> Parent\nParent <|-u- Reader');
  assert.deepEqual(turned.input.edges.map(e => e.inheritanceGrouping), [undefined, 'separate']);
  assert.ok(turned.input.edges.every(e => e.from === 'Reader' && e.to === 'Parent'));
});

test('only the final global threshold affects Class and Object source', async () => {
  const include = createMemoryIncludeResolver({ 'routes.iuml': '\n  skinparam groupInheritance 02' });
  const source = 'skinparam groupInheritance 2147483648\n!include routes.iuml\nclass Service';
  const included = await compileTextAsync(source, { include });
  assert.equal(included.input.layoutOptions.groupInheritance, 2);
  const at = included.sourceMap['layoutOptions.groupInheritance'];
  assert.deepEqual([at.file, at.line, at.column], ['routes.iuml', 2, 30]);
  const overflow = validate('  skinparam groupInheritance 2147483648\nclass Service');
  assert.equal(overflow.ok, false);
  assert.equal(overflow.diagnostics[0].code, 'text-unsupported');
  assert.deepEqual(overflow.diagnostics[0].location, { line: 1, column: 30 });
  const fallback = compileText('skinparam groupInheritance 2\nskinparam groupInheritance +2\nclass Service');
  assert.equal(fallback.input.layoutOptions.groupInheritance, 1);
  assert.equal(fallback.diagnostics[0].code, 'text-style-noop');
  const sequence = compileText('skinparam groupInheritance 2147483648\nparticipant Crew\nparticipant Depot\nCrew -> Depot: open');
  assert.equal(sequence.ok, true);
  assert.equal(sequence.diagnostics[0].code, 'text-style-noop');
  const body = compileText('class Service\nnote right of Service\nskinparam groupInheritance 2\nend note');
  assert.equal(body.input.nodes[1].label, 'skinparam groupInheritance 2');
  assert.equal(body.input.layoutOptions?.groupInheritance, undefined);
});
