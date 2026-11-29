import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, exportXmi, parseText, render, rendererNames } from '@inkstick/core';

const classSource = await readFile(new URL('../examples/class-ancestor-mask-source.ink', import.meta.url), 'utf8');
const stateSource = await readFile(new URL('../examples/state-ancestor-mask-source.ink', import.meta.url), 'utf8');

test('native hidden owners lower to canonical mask policies with source locations', () => {
  const classes = compileText(classSource);
  assert.equal(classes.ok, true);
  assert.deepEqual(classes.input.viewOptions, { hiddenAncestors: 'mask' });
  assert.deepEqual(classes.sourceMap['viewOptions.hiddenAncestors'], { line: 11, column: 1 });
  const states = compileText(stateSource);
  assert.equal(states.ok, true);
  assert.deepEqual(states.input.viewOptions, { hiddenAncestors: 'mask',
    retainHiddenFrames: [{ owner: 'ReceiptCheck', when: 'enclosed-content' }],
  });
  assert.deepEqual(states.sourceMap['viewOptions.retainHiddenFrames.0.owner'], { line: 4, column: 1 });
  assert.equal(exportXmi(parseText(stateSource)).model.nodes.find(node => node.id === 'Pending').parent, 'ReceiptCheck');
});

for (const renderer of rendererNames) {
  test(`${renderer} keeps a native State frame only while its relationships are enclosed`, async () => {
    const options = { renderer, metadata: false };
    const scopedClass = await render(classSource, options);
    assert.deepEqual(scopedClass.layout.nodes.map(({ node }) => node.id), ['Board']);
    assert.doesNotMatch(scopedClass.svg, /Sorting|Dispatch worksheet|Storage procedure/);
    const enclosed = await render(stateSource, options);
    assert.deepEqual(enclosed.layout.nodes.map(({ node }) => node.id).sort(), ['ReceiptCheck', 'Released']);
    assert.match(enclosed.svg, /ReceiptCheck/);
    assert.doesNotMatch(enclosed.svg, /Pending|Approved|check receipt/);
    const crossing = stateSource.replace('@enduml', 'ReceiptCheck.Pending --> Released\n@enduml');
    const model = parseText(crossing);
    assert.equal(model.edges[1].from, 'Pending');
    const outside = await render(model, options);
    assert.deepEqual(outside.layout.nodes.map(({ node }) => node.id), ['Released']);
    assert.doesNotMatch(outside.svg, /ReceiptCheck/);
  });
}
