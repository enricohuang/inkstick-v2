import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, render, stateBoundaryOwners, validate } from '@inkstick/core';

test('compact State markers carry boundary ownership through both SVG renderers', async () => {
  const source = await readFile(new URL('../examples/source-state-display-stencils.ink', import.meta.url), 'utf8');
  const compiled = compileText(source);
  assert.equal(compiled.ok, true);
  const { nodes, edges } = compiled.input;
  assert.deepEqual(nodes.slice(1, 6).map(({ id, kind, stateNotation }) => [id, kind, stateNotation]), [
    ['Entry', 'entry-point', undefined],
    ['Receive', 'state', 'input-pin'],
    ['Deliver', 'state', 'sdl-receive'],
    ['Completed', 'state', 'expansion-output'],
    ['Exit', 'exit-point', undefined],
  ]);
  assert.deepEqual([...stateBoundaryOwners(compiled.input)], [
    ['Entry', 'Dispatch'], ['Receive', 'Dispatch'], ['Completed', 'Dispatch'], ['Exit', 'Dispatch'],
  ]);
  assert.deepEqual(edges.slice(0, 4).map(({ from, to, trigger }) => [from, to, trigger]), [
    ['Entry', 'Receive', undefined], ['Receive', 'Deliver', 'accept'],
    ['Deliver', 'Completed', 'record'], ['Completed', 'Exit', undefined],
  ]);
  assert.deepEqual(compiled.sourceMap['nodes.2.stateNotation'], { line: 4, column: 19 });
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { svg } = await render(compiled.input, { renderer });
    for (const shape of ['input-pin', 'sdl-receive', 'expansion-output']) {
      assert.ok(svg.includes('data-state-symbol="' + shape + '"'));
    }
    assert.ok(svg.includes('data-node="Entry" data-kind="entry-point"'));
    assert.ok(svg.includes('data-node="Exit" data-kind="exit-point"'));
  }
});

test('State marker admission and diagnostics use the completed scope and authored marker', () => {
  const noOwner = compileText('state West <<inputPin>>');
  assert.equal(noOwner.ok, false);
  assert.deepEqual(noOwner.diagnostics.map(({ code, location }) => [code, location]), [
    ['text-syntax', { line: 1, column: 14 }],
  ]);
  const composite = compileText('state Dispatch <<outputPin>> {\n state Ready\n}');
  assert.equal(composite.input.nodes[0].stateNotation, undefined);
  assert.equal(composite.diagnostics[0].code, 'text-state-symbol-noop');
  const rows = validate('state Dispatch {\n state "Box: in" as Box <<INPUTPIN>> : entry / prepare\n}');
  assert.equal(rows.ok, true);
  assert.deepEqual(rows.diagram.nodes.find(node => node.id === 'Box').body, ['entry / prepare']);
  assert.equal(rows.diagnostics[0].code, 'state-symbol-body');
  const repeated = compileText('state Dispatch {\n state West <<expansionInput>>\n state West <<inputPin>> <<Audited>>\n}');
  assert.deepEqual(repeated.input.nodes[1].stereotypes, ['inputPin', 'Audited']);
  assert.equal(repeated.input.nodes[1].stateNotation, undefined);
});
