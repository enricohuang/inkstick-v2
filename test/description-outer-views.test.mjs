import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, exportXmi, render, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/description-outer-views.ink', import.meta.url), 'utf8');
const read = (element, arrow, label = 'handoff') => compileText(
  `${element} Intake\n${element} Ledger\nIntake ${arrow} Ledger : ${label}`,
);

test('Component description heads and solid Dependency ink retain their canonical identities', () => {
  const result = compileText(example);
  assert.ok(result.ok);
  const [source, filled, dependency] = result.input.edges;
  assert.deepEqual([source.kind, filled.kind, dependency.kind], ['association', 'association', 'dependency']);
  assert.deepEqual(source.endNotation, { source: 'square', target: 'encircled-plus' });
  assert.deepEqual(filled.endNotation, { target: 'filled-arrow' });
  assert.equal(filled.style.line, 'bold');
  assert.equal(dependency.style.line, 'solid');
  assert.deepEqual(result.sourceMap['edges.2.style.line'], { line: 8, column: 8 });
  assert.deepEqual(exportXmi(result.input).model.edges, result.input.edges);
  const connector = read('component', '-~.').input.edges[0];
  assert.equal(connector.kind, 'connector');
  assert.equal(connector.style.line, 'dashed');
  assert.equal(connector.layout.length, 3);
  assert.deepEqual(read('component', '<<--').input.edges[0].endNotation, { source: 'filled-arrow' });
});

test('Deployment glyphs stay at their written ends and dotted realization retains orientation', () => {
  const viewed = read('artifact', '<|--').input.edges[0];
  assert.deepEqual([viewed.from, viewed.to, viewed.kind], ['Intake', 'Ledger', 'association']);
  assert.deepEqual(viewed.endNotation, { source: 'generalization' });
  const relation = read('artifact', '<|..').input.edges[0];
  assert.deepEqual([relation.from, relation.to, relation.kind], ['Ledger', 'Intake', 'realization']);
  assert.equal(relation.endNotation, undefined);
  assert.deepEqual(read('artifact', '<--o').input.edges[0].endNotation, { target: 'aggregation' });
  assert.deepEqual(read('artifact', String.raw`--\\`).input.edges[0].endNotation, { target: 'half-arrow-clockwise' });
});

test('Use Case description marks coexist with Generalization and Include', () => {
  const whole = read('usecase', 'o-->').input.edges[0];
  assert.equal(whole.kind, 'association');
  assert.deepEqual(whole.endNotation, { source: 'aggregation' });
  assert.equal(whole.navigation, 'target');
  assert.equal(read('usecase', '<|--').input.edges[0].kind, 'generalization');
  const included = read('usecase', '..>', '<<include>>');
  assert.ok(included.ok);
  const include = included.input.edges[0];
  assert.equal(include.kind, 'include');
  assert.equal(include.showKindLabel, false);
  assert.deepEqual(included.sourceMap['edges.0.showKindLabel'], { line: 3, column: 21 });
  assert.deepEqual(read('usecase', '--//').input.edges[0].endNotation, { target: 'half-arrow-counterclockwise' });
});

for (const renderer of rendererNames) {
  test(`${renderer} displays description glyphs with the source-selected shaft`, async () => {
    const result = await render(example, { renderer });
    assert.match(result.svg, /data-kind="association" data-source-marker="square" data-target-marker="encircled-plus"/);
    assert.match(result.svg, /data-kind="association" data-source-marker="none" data-target-marker="arrow-filled"/);
    assert.match(result.svg, /data-kind="dependency" data-source-marker="none" data-target-marker="open"/);
  });
}
