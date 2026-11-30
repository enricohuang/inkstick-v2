import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { compileText, NodeNameIndex, render, rendererNames } from '@inkstick/core';

const source = readFileSync(new URL('../examples/source-namespace-separator-defaults.ink', import.meta.url), 'utf8');

test('separator changes apply to later names and preserve earlier literal endpoint IDs', () => {
  const result = compileText(source);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  const index = new NodeNameIndex(result.input.nodes);
  const receiving = index.find(['Ops.Receiving'])[0];
  const dispatch = index.find(['Ops.Dispatch'])[0];
  assert.equal(receiving.label, 'Receiving desk');
  assert.equal(dispatch.label, 'Ops.Dispatch');
  assert.equal(index.find(['Ops', 'Registry'])[0].parent, 'Ops');
  assert.deepEqual(result.input.edges.map(({ from, to }) => [from, to]), [[receiving.id, dispatch.id]]);
  assert.deepEqual(result.sourceMap['nodes.0.qualifiedName'], { line: 4, column: 27 });
});

test('the separator command reports malformed values and preserves Sequence captions', () => {
  const invalid = compileText('set separator "."\nclass View');
  assert.equal(invalid.ok, false);
  assert.equal(invalid.diagnostics[0].code, 'text-syntax');
  assert.deepEqual(invalid.diagnostics[0].location, { line: 1, column: 15 });
  const sequence = compileText('set separator none\nHarbor.Left -> Harbor.Right');
  assert.ok(sequence.ok, JSON.stringify(sequence.diagnostics));
  assert.deepEqual(sequence.input.participants.map(participant => participant.label), ['Harbor.Left', 'Harbor.Right']);
  const warning = sequence.diagnostics.find(row => row.code === 'sequence-namespace-separator-noop');
  assert.deepEqual(warning.location, { line: 1, column: 15 });
});

for (const renderer of rendererNames) {
  test(renderer + ' draws literal dots and the later qualified namespace', async () => {
    const { svg, layout } = await render(source, { renderer });
    assert.ok(svg.includes('Receiving desk') && svg.includes('Ops.Dispatch'));
    assert.equal(layout.nodes.filter(({ node }) => node.kind === 'package').length, 1);
    assert.equal(layout.edges.length, 1);
  });
}
