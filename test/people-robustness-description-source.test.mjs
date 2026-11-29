import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, exportXmi, render, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/people-robustness-description-source.ink', import.meta.url), 'utf8');

test('native people and robustness icons lower to Description roles and retain scoped aliases', () => {
  const result = compileText(example);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'deployment');
  assert.deepEqual(result.input.nodes.map(({ kind, descriptionShape }) => [kind, descriptionShape]), [
    ['package', 'package'], ['group', 'boundary'], ['group', 'control'], ['group', 'entity'],
    ['group', 'person'], ['group', 'collections'],
  ]);
  assert.deepEqual(result.input.nodes[3].qualifiedName, ['Station', 'Receipt']);
  assert.deepEqual(result.sourceMap['nodes.3.descriptionShape'], { line: 5, column: 3 });
  assert.deepEqual(result.sourceMap['nodes.3.label'], { line: 5, column: 10 });
  assert.ok(result.input.edges.every(edge => edge.kind === 'view-connection'));
  assert.equal(exportXmi(result.input).packageCount, 1);
});

test('the shared declarations remain participant heads in Sequence source', () => {
  const result = compileText('boundary Counter\ncontrol Review\nentity Receipt\ncollections Copies\nCounter -> Review : check');
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'sequence');
  assert.deepEqual(result.input.participants.map(participant => participant.kind),
    ['boundary', 'control', 'entity', 'collections']);
  const person = compileText('participant Review\nperson Courier\nReview -> Courier');
  assert.equal(person.ok, false);
  assert.deepEqual(person.diagnostics[0].location, { line: 2, column: 8 });
});

test('an explicit Use Case reader can contain a graphical Control and a typed Use Case', () => {
  const result = compileText('diagram use-case\ncontrol Review\nusecase Sign\nReview --> Sign');
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.deepEqual(result.input.nodes.map(({ kind, descriptionShape }) => [kind, descriptionShape]),
    [['group', 'control'], ['usecase', 'usecase']]);
  assert.equal(result.input.edges[0].kind, 'view-connection');
});

for (const renderer of rendererNames) {
  test(`${renderer} draws all five external captions from compact source`, async () => {
    const { svg } = await render(example, { renderer });
    for (const shape of ['boundary', 'control', 'entity', 'person', 'collections'])
      assert.ok(svg.includes('data-description-shape="' + shape + '"'));
    assert.ok(svg.includes('Shift supervisor'));
    assert.ok(svg.includes('Signed copies'));
  });
}
