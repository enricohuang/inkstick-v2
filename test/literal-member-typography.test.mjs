import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, render, rendererNames, validateModel } from '@inkstick/core';

const input = JSON.parse(await readFile(new URL('../examples/literal-member-typography.json', import.meta.url), 'utf8'));

function ink(svg, label) {
  const document = new DOMParser().parseFromString(svg, 'image/svg+xml');
  const node = Array.from(document.getElementsByTagName('text')).find(text => text.textContent === label);
  return [Number(node?.getAttribute('font-size')), node?.getAttribute('fill')];
}

test('body and literal row presentation styles are measured and drawn by both backends', async () => {
  for (const renderer of rendererNames) {
    const { svg } = await render(input, { renderer });
    assert.deepEqual(ink(svg, 'Batch number'), [21, '#26556d']);
    assert.deepEqual(ink(svg, 'Seal code'), [24, '#6c2a50']);
  }
});

test('direct row style keeps precedence and missing faces report their authored paths', async () => {
  const model = diagram('class').class('Register', 'Register', {
    body: ['Batch number'],
    bodyPresentations: { 0: { textStyle: { size: 21 } } },
    bodyTextStyles: { 0: { size: 28, color: '#604371' } },
  }).build();
  assert.deepEqual(ink((await render(model)).svg, 'Batch number'), [28, '#604371']);

  const broken = structuredClone(input);
  broken.nodes[0].bodyPresentations[0].textStyle.font = 'UnregisteredLedgerFace';
  broken.nodes[1].memberCompartments[0].rows[0].presentation.textStyle.font = 'UnregisteredLedgerFace';
  const checked = validateModel(broken);
  assert.equal(checked.ok, false);
  assert.deepEqual(checked.diagnostics.map(diagnostic => diagnostic.path), [
    'nodes.0.bodyPresentations.0.textStyle.font',
    'nodes.1.memberCompartments.0.rows.0.presentation.textStyle.font',
  ]);
});
