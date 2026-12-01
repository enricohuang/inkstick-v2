import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, render, rendererNames } from '@inkstick/core';

const prefix = 'class A\nclass B\nA -- B\n(A, B) .. ';

test('compact end caption ownership stays distinct from the actual box and tether caption', () => {
  for (const [source, id, location, column] of [
    ['"draft" Box', 'Box', 11, 19], ['"draft"Box', 'Box', 11, 18],
    ['"one"/owner Box', 'Box', 11, 23], ['"one"/"short role" Box', 'Box', 11, 30],
    ['/proof Box', 'Box', 12, 18], ['/proof', 'f', 12, 16],
  ]) {
    const result = compileText(prefix + source + ' : Trace');
    assert.equal(result.ok, true, source);
    assert.equal(result.input.edges[0].associationClass, id, source);
    assert.equal(result.input.edges[0].associationAttachment.label, 'Trace', source);
    assert.deepEqual(result.diagnostics.map(row => [row.code, row.location.column]), [['text-attachment-caption-noop', location]], source);
    assert.equal(result.sourceMap['edges.0.associationAttachment.node'].column, column, source);
  }
  const quoted = compileText(prefix + '"/proof"');
  assert.equal(quoted.ok, true);
  assert.equal(quoted.input.nodes.at(-1).label, '/proof');
  assert.deepEqual(quoted.diagnostics, []);
  const incomplete = compileText(prefix + '"1"/ Box');
  assert.equal(incomplete.ok, false);
  assert.match(incomplete.diagnostics[0].message, /immediately after \//);
  assert.equal(incomplete.diagnostics[0].location.column, 15);
});

test('runnable source only paints the colon caption and the actual box', async () => {
  const source = await readFile(new URL('../examples/association-tuple-end-captions.ink', import.meta.url), 'utf8');
  for (const renderer of rendererNames) {
    const styled = await render(source, { renderer });
    const plain = await render(source.replace('"one review"/reviewer ', ''), { renderer });
    assert.equal(styled.svg, plain.svg);
    assert.match(styled.svg, /Confirm container seal/);
  }
});
