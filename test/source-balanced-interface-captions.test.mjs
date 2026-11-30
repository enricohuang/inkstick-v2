import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, render } from '@inkstick/core';

const fixture = await readFile(new URL('../examples/source-balanced-interface-captions.ink', import.meta.url), 'utf8');

test('the final unqualified interface-spacing value reaches earlier declarations and measured geometry', async () => {
  const source = fixture.replace('component Producer', 'skinparam fixCircleLabelOverlapping false\ncomponent Producer');
  const compiled = compileText(source);
  assert.equal(compiled.ok, true);
  assert.equal(compiled.input.layoutOptions.balanceInterfaceLabels, true);
  assert.equal(compiled.input.nodes.find(node => node.id === 'Contract').label, 'Shipment reviews\nProcessing windows');
  assert.deepEqual(compiled.sourceMap['layoutOptions.balanceInterfaceLabels'], { line: 6, column: 37 });
  const { layout } = await render(compiled.input);
  assert.ok(layout.nodes.find(({ node }) => node.id === 'Contract').interfaceLabelTop > 0);
});

test('quoted values take the false fallback and inapplicable or qualified settings stay located', () => {
  const fallback = compileText(fixture.replace('true', '"true"'));
  assert.equal(fallback.ok, true);
  assert.equal(fallback.input.layoutOptions.balanceInterfaceLabels, false);
  assert.deepEqual(fallback.diagnostics.map(({ code, path, location }) => [code, path, location]), [
    ['text-style-noop', 'layoutOptions.balanceInterfaceLabels', { line: 5, column: 37 }],
  ]);
  const name = 'skinparam fixCircleLabelOverlapping';
  const outside = compileText(`${name} true\nclass A\nclass B\nA --> B`);
  assert.equal(outside.ok, true);
  assert.equal(outside.input.layoutOptions?.balanceInterfaceLabels, undefined);
  assert.deepEqual(outside.diagnostics[0].location, { line: 1, column: 37 });
  const qualified = compileText(fixture.replace(`${name} true`, `${name}<<sample>> true`));
  assert.equal(qualified.ok, true);
  assert.equal(qualified.input.layoutOptions?.balanceInterfaceLabels, undefined);
  assert.deepEqual(qualified.diagnostics[0].location, { line: 5, column: 1 });
  const missing = compileText(fixture.replace(`${name} true`, name));
  assert.equal(missing.ok, false);
  assert.equal(missing.diagnostics[0].code, 'text-syntax');
  const scoped = compileText(fixture.replace(`${name} true`, 'skinparam component {\n  fixCircleLabelOverlapping true\n}'));
  assert.equal(scoped.ok, true);
  assert.equal(scoped.input.layoutOptions?.balanceInterfaceLabels, undefined);
  assert.equal(scoped.diagnostics[0].code, 'text-style-noop');
  assert.deepEqual(scoped.diagnostics[0].location, { line: 6, column: 3 });
});
