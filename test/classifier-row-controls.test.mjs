import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, render, rendererNames } from '@inkstick/core';

const source = await readFile(new URL('../examples/classifier-row-controls.ink', import.meta.url), 'utf8');

test('compact row controls survive ordered compartments and keep their source address', () => {
  const result = compileText(source);
  assert.deepEqual(result.diagnostics, []);
  const [dispatch, review] = result.input.nodes;
  const [intake, audit] = dispatch.memberCompartments;
  assert.equal(intake.rows[0].member.name, 'signature');
  assert.deepEqual(intake.rows[0].member.textStyle, { alignment: 'right' });
  assert.deepEqual(intake.rows[1].member.textStyle, { alignment: 'left' });
  assert.deepEqual(audit.rows[0].member.textStyle, { alignment: 'left' });
  assert.equal(audit.rows[1].member.display, 'Printed\nSeal retained');
  assert.deepEqual(audit.rows[1].member.textStyle, { alignment: 'right' });
  assert.deepEqual(review.body, ['RECEIVED\n', 'SEALED\r']);
  assert.deepEqual(review.bodyTextStyles, { 0: { alignment: 'left' }, 1: { alignment: 'right' } });
  const path = 'nodes.0.memberCompartments.1.rows.1.member.textStyle.alignment';
  assert.equal(result.sourceMap[path].line, 8);
  assert.equal(result.sourceMap[path].column, source.split('\n')[7].lastIndexOf('\\') + 1);
});

test('escaped controls remain display data and source functions set explicit alignment', () => {
  const compiled = compileText(String.raw`class Parcel {
Owner\\r
Ledger %right_align()
}`);
  const parcel = compiled.input.nodes[0];
  assert.equal(parcel.attributes[0], String.raw`Owner\r`);
  assert.deepEqual(parcel.attributes[1], { name: 'Ledger', textStyle: { alignment: 'right' } });
});

for (const renderer of rendererNames) test(renderer + ' projects compact row alignment through the shared renderer', async () => {
  const result = compileText(source);
  const { svg, layout } = await render(result.input, { renderer });
  const dispatch = layout.nodes.find(node => node.node.id === 'Dispatch');
  const [signature, prose, , confirm, printed, retained] = dispatch.compartments.flat();
  assert.equal(signature.appearance.style.alignment, 'right');
  assert.equal(prose.appearance.style.alignment, 'left');
  assert.equal(confirm.appearance.style.alignment, 'left');
  assert.equal(printed.appearance.style.alignment, 'right');
  assert.equal(retained.appearance.style.alignment, 'right');
  assert.match(svg, />Seal retained<\/text>/);
});
