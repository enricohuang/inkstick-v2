import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, render, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/graph-explicit-directions.ink', import.meta.url), 'utf8');

test('explicit Class arrow placement keeps its semantic ends and points to the direction token', () => {
  const result = compileText(example);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.deepEqual(result.input.edges.map(({ from, to, kind, layout }) => [from, to, kind, layout]), [
    ['Control', 'Receiver', 'directed-association', { direction: 'right' }],
    ['Auditor', 'Receiver', 'directed-association', { direction: 'right' }],
  ]);
  assert.deepEqual(result.sourceMap['edges.0.layout.direction'], { line: 5, column: 10 });
  assert.deepEqual(result.sourceMap['edges.1.layout.direction'], { line: 6, column: 12 });
  assert.equal(result.sourceMap['edges.1.layout.priority'], undefined);
});

test('explicit directions keep the drawn ends on Package and State Frame connections', () => {
  const pkg = compileText('package Intake {}\npackage Ledger {}\nIntake <-u- Ledger');
  assert.ok(pkg.ok);
  assert.deepEqual(pkg.input.edges[0], {
    from: 'Intake', to: 'Ledger', kind: 'view-connection', navigation: 'source', layout: { direction: 'up' },
  });
  const state = compileText('frame Intake {\n  state Ready\n}\nstate Review\nIntake -le-> Review');
  assert.ok(state.ok);
  assert.deepEqual(state.input.edges[0], {
    from: 'Intake', to: 'Review', kind: 'view-connection', navigation: 'target', layout: { direction: 'left' },
  });
  const initial = compileText('state Ready\n[*] -up-> Ready');
  assert.ok(initial.ok);
  assert.equal(initial.input.edges[0].layout.direction, 'up');
  assert.equal(initial.input.nodes.find(node => node.id === initial.input.edges[0].from).kind, 'initial');
});

test('explicit placement errors locate the unknown token and leave the surrounding shaft intact', () => {
  for (const token of ['side', 'lef']) {
    const result = compileText(`class Start\nclass Finish\nStart -${token}-> Finish`);
    assert.equal(result.ok, false);
    assert.deepEqual(result.diagnostics[0].location, { line: 3, column: 8 });
    assert.deepEqual(result.diagnostics[0].endLocation, { line: 3, column: 8 + token.length });
    assert.deepEqual(result.diagnostics[0].expected, ['relationship direction']);
  }
});

for (const renderer of rendererNames) {
  test(`${renderer} draws the directed model and its two captions`, async () => {
    const result = await render(example, { renderer });
    assert.match(result.svg, /forward the record/);
    assert.match(result.svg, /confirm the handoff/);
    const positions = new Map(result.layout.nodes.map(node => [node.node.id, node.x]));
    assert.ok(positions.get('Control') < positions.get('Receiver'));
    assert.ok(positions.get('Auditor') < positions.get('Receiver'));
  });
}
