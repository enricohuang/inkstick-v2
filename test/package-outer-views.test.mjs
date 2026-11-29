import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, exportXmi, render, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/package-outer-views.ink', import.meta.url), 'utf8');
const read = arrow => compileText(`package Intake {}\npackage Ledger {}\nIntake ${arrow} Ledger`);

test('Package source triangles and filled arrows retain written ends and literal end roles', () => {
  const compiled = compileText(example);
  assert.ok(compiled.ok);
  const [first, second, third, dependency] = compiled.input.edges;
  assert.deepEqual([first.from, first.to, first.kind, first.sourceRole, first.targetRole],
    ['Intake', 'Ledger', 'view-connection', '1', '8']);
  assert.deepEqual(first.endNotation, { source: 'generalization' });
  assert.deepEqual(second.endNotation, { target: 'barred-triangle' });
  assert.deepEqual(third.endNotation, { target: 'filled-arrow' });
  assert.equal(third.style.line, 'bold');
  assert.deepEqual(compiled.sourceMap['edges.0.endNotation'], { line: 7, column: 12 });
  assert.deepEqual([dependency.from, dependency.to, dependency.kind], ['Intake', 'Delivery', 'dependency']);
  const packet = exportXmi(compiled.input);
  assert.equal(packet.relationshipCount, 1);
  assert.deepEqual(packet.model.edges.map(edge => edge.endNotation), compiled.input.edges.map(edge => edge.endNotation));
});

test('Package shaft styles and directions are independent from the endpoint glyphs', () => {
  for (const [arrow, line, end] of [
    ['~.-@', 'dashed', { target: 'filled-circle' }],
    ['~[plain]~#', 'dotted', { target: 'square' }],
    ['<|:--', undefined, { source: 'dotted-triangle' }],
    ['--//', undefined, { target: 'half-arrow-counterclockwise' }],
    [String.raw`--\\`, undefined, { target: 'half-arrow-clockwise' }],
  ]) {
    const result = read(arrow);
    assert.ok(result.ok, arrow);
    const edge = result.input.edges[0];
    assert.deepEqual([edge.from, edge.to, edge.kind], ['Intake', 'Ledger', 'view-connection']);
    assert.deepEqual(edge.endNotation, end);
    assert.equal(edge.style?.line, line);
  }
  const realization = read('<|..').input.edges[0];
  assert.deepEqual([realization.from, realization.to, realization.kind], ['Ledger', 'Intake', 'realization']);
  assert.equal(realization.endNotation, undefined);
  const mixedRealization = read('~.|>').input.edges[0];
  assert.deepEqual([mixedRealization.from, mixedRealization.to, mixedRealization.kind], ['Intake', 'Ledger', 'realization']);
  assert.equal(read('=.>').input.edges[0].kind, 'dependency');
  const twoWayDependency = read('<..>').input.edges[0];
  assert.deepEqual([twoWayDependency.kind, twoWayDependency.navigation], ['dependency', 'both']);
  const reverseView = read('<--x').input.edges[0];
  assert.deepEqual([reverseView.from, reverseView.to, reverseView.navigation], ['Intake', 'Ledger', 'source']);
  assert.deepEqual(reverseView.endNotation, { target: 'non-navigable' });
});

test('malformed half heads and misplaced tilde runs report the physical source span', () => {
  for (const [arrow, column] of [['--' + String.fromCharCode(92), 12], ['-~.', 9]]) {
    const result = read(arrow);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].code, 'text-syntax');
    assert.deepEqual(result.diagnostics[0].location, { line: 3, column });
  }
});

for (const renderer of rendererNames) {
  test(`${renderer} draws named outer Package view glyphs on the authored ends`, async () => {
    const drawing = await render(example, { renderer });
    assert.match(drawing.svg, /data-kind="view-connection" data-source-marker="triangle" data-target-marker="none"/);
    assert.match(drawing.svg, /data-kind="view-connection" data-source-marker="none" data-target-marker="triangle-bar"/);
    assert.match(drawing.svg, /data-kind="view-connection" data-source-marker="none" data-target-marker="arrow-filled"/);
  });
}
