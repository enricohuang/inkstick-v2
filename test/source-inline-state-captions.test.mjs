import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, render } from '@inkstick/core';

const fixture = await readFile(new URL('../examples/source-inline-state-captions.ink', import.meta.url), 'utf8');

test('final State skin setting and inline arrow options retain separate origins', async () => {
  const compiled = compileText(fixture);
  assert.equal(compiled.ok, true);
  const [submit, approve, revise] = compiled.input.edges;
  assert.deepEqual([submit.labelPlacement, approve.labelPlacement, revise.labelPlacement], ['node', 'node', 'node']);
  assert.deepEqual(compiled.sourceMap['edges.0.labelPlacement'], { line: 9, column: 18 });
  const written = fixture.split('\n')[6];
  assert.deepEqual(compiled.sourceMap['edges.2.labelPlacement'], { line: 7, column: written.indexOf('node') + 1 });
  assert.deepEqual(compiled.sourceMap['edges.2.rankConstraint'], { line: 7, column: written.indexOf('norank') + 1 });
  assert.deepEqual([submit.from, submit.to, submit.trigger, submit.guard, submit.effect],
    ['Ready', 'Inspecting', 'submit', 'signed', 'open record']);
  assert.equal(revise.rankConstraint, false);
  assert.equal(revise.style.line, 'dashed');
  const { svg } = await render(compiled.input);
  assert.equal([...svg.matchAll(/data-edge-label-node="true"/g)].length, 3);
});

test('the final none yields to an explicit node and located diagnostics retain malformed forms', () => {
  const input = ['state A', 'state B', 'skinparam StateDiagramEdgeLabelStyle node', 'A --> B : first',
    'A <-[NODE,node]- B : second', 'skinparam StateDiagramEdgeLabelStyle none',
    'skinparam StateDiagramEdgeLabelStyle<<detail>> node'].join('\n');
  const resolved = compileText(input);
  assert.equal(resolved.ok, true);
  const [ordinary, reverse] = resolved.input.edges;
  assert.equal(ordinary.labelPlacement, undefined);
  assert.deepEqual([reverse.from, reverse.to, reverse.labelPlacement], ['B', 'A', 'node']);
  assert.deepEqual(resolved.sourceMap['edges.1.labelPlacement'], { line: 5, column: 11 });
  assert.ok(resolved.diagnostics.some(diagnostic => diagnostic.code === 'text-style-noop' && diagnostic.location?.line === 7));

  const outside = compileText('class A\nclass B\nA -[node]-> B : link');
  assert.equal(outside.ok, true);
  assert.equal(outside.input.edges[0].labelPlacement, undefined);
  assert.deepEqual(outside.diagnostics[0].location, { line: 3, column: 5 });
  assert.equal(outside.diagnostics[0].code, 'text-label-placement-noop');

  for (const arrow of ['A -[none]-> B : x', 'A -[node]-> B :', 'A <-[node]-> B : x', 'A -[node,]-> B : x']) {
    const invalid = compileText(`state A\nstate B\n${arrow}`);
    assert.equal(invalid.ok, false, arrow);
    assert.ok(invalid.diagnostics.some(diagnostic => diagnostic.code === 'text-syntax' && diagnostic.location?.line === 3));
  }
});
