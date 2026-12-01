import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, render, rendererNames } from '@inkstick/core';

const setup = 'class A\nclass B\nA -- B\n(A, B) ';
const example = await readFile(new URL('../examples/association-tuple-joined-marks.ink', import.meta.url), 'utf8');

test('an attached direction and circle mark keep separate positions and target identity', () => {
  const ordinary = compileText(setup + '..0Box');
  assert.ok(ordinary.ok);
  const baseLayout = ordinary.input.edges[0].layout;
  const cases = [['..r0Box', 12, 'provided'], ['..ri0 Box', 14, 'provided'], ['..up(0Box', 14, 'assembly'], ['..d( Box', 13, 'required']];
  for (const [suffix, column, mark] of cases) {
    const parsed = compileText(setup + suffix);
    assert.ok(parsed.ok, JSON.stringify(parsed.diagnostics));
    const edge = parsed.input.edges[0];
    assert.equal(edge.associationClass, 'Box');
    assert.deepEqual(edge.associationAttachment.interfaces, { target: mark });
    assert.deepEqual(parsed.sourceMap['edges.0.associationClass'], { line: 4, column });
    assert.deepEqual(edge.layout, baseLayout);
    assert.deepEqual(parsed.diagnostics.map(diagnostic => diagnostic.code), ['text-attachment-layout-noop']);
  }
});

test('a leading marker changes the joined zero boundary only for a bare target', () => {
  const bare = compileText(setup + '0..r0Box');
  assert.ok(bare.ok);
  const target = bare.input.nodes.find(node => node.id === bare.input.edges[0].associationClass);
  assert.equal(target.label ?? target.id, '0Box');
  assert.deepEqual(bare.input.edges[0].associationAttachment.interfaces, { source: 'provided' });
  for (const suffix of ['0..r0 Box', '0..r0"Named Box"']) {
    const spaced = compileText(setup + suffix);
    assert.ok(spaced.ok, JSON.stringify(spaced.diagnostics));
    assert.deepEqual(spaced.input.edges[0].associationAttachment.interfaces, { source: 'provided', target: 'provided' });
  }
});

test('joined non-interface marks and malformed punctuation keep their separate diagnostics', () => {
  const marked = compileText(setup + '..r+Box');
  assert.ok(marked.ok);
  assert.deepEqual(marked.input.edges[0].associationAttachment.endNotation, { target: 'encircled-plus' });
  assert.deepEqual(marked.diagnostics.map(diagnostic => diagnostic.code), ['text-attachment-layout-noop', 'text-compact-direction']);
  const invalid = compileText(setup + '..r>Box');
  assert.equal(invalid.ok, false);
  assert.equal(invalid.diagnostics.at(-1).message, 'Unexpected text ">Box".');
  assert.deepEqual(invalid.diagnostics.at(-1).location, { line: 4, column: 11 });
});

test('both renderers retain the joined marks and the authored captions', async () => {
  const parsed = compileText(example);
  assert.ok(parsed.ok);
  assert.deepEqual(parsed.input.edges.map(edge => edge.associationAttachment.interfaces.target), ['provided', 'assembly']);
  for (const renderer of rendererNames) {
    const view = await render(example, { renderer });
    assert.match(view.svg, /validate seal/);
    assert.match(view.svg, /signed report/);
  }
});
