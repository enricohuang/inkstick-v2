import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { classifierSymbols, classifierViewNotation, exportXmi, nodeNotation, render, rendererNames, validateModel } from '@inkstick/core';

const example = JSON.parse(await readFile(new URL('../examples/graph-notation-exclusions.json', import.meta.url), 'utf8'));

test('visual notation and language classifier selectors use independent identities', () => {
  assert.deepEqual(classifierSymbols, ['circle', 'diamond']);
  assert.equal(nodeNotation({ kind: 'association' }), 'association-diamond');
  assert.equal(nodeNotation({ kind: 'group', descriptionShape: 'circle' }), 'interface-circle');
  assert.equal(nodeNotation({ kind: 'class', classifierNotation: 'record' }), 'classifier-box');
  assert.equal(classifierViewNotation({ kind: 'class', classifierNotation: 'record' }), 'record');
  assert.deepEqual(example.nodes.map(nodeNotation), ['classifier-box', 'interface-circle', 'object-json']);
  const exported = exportXmi(example).model;
  assert.equal(exported.nodes.length, 3);
  assert.deepEqual(exported.viewRules[0].excludeNotations, ['interface-circle', 'object-json']);
  const invalid = validateModel({ ...example, viewRules: [{ ...example.viewRules[0], excludeNotations: ['record'] }] });
  assert.deepEqual(invalid.diagnostics.map(({ code, path }) => [code, path]), [['schema', 'viewRules.0.excludeNotations.0']]);
});

for (const renderer of rendererNames) {
  test(`${renderer} excludes the selected presentation shapes from removal`, async () => {
    const options = { renderer, metadata: false };
    const picture = await render(example, options);
    assert.deepEqual(picture.layout.nodes.map(({ node }) => node.id).sort(), ['Contract', 'Payload']);
    assert.match(picture.svg, /Receipt contract/);
    assert.match(picture.svg, /confirmed/);
    assert.doesNotMatch(picture.svg, /Internal worksheet|accepted/);
    const captionRules = [{ action: 'hide', selector: { kind: 'all' }, area: 'attributes', excludeNotations: ['classifier-box'] }];
    const shown = await render({ ...example, viewRules: captionRules }, options);
    assert.match(shown.svg, /accepted/);
  });
}
