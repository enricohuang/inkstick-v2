import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, render, rendererNames } from '@inkstick/core';

const source = 'class Parcel\nclass Scan\nScan -- Parcel\n';
const tuple = '(Parcel, Scan) ';
const messages = result => result.diagnostics.map(({ code, location }) => [code, location.line, location.column]);

test('a compact direction consumes its physical text while the tether keeps its glyphs', async () => {
  const [actual, ordinary] = ['<..left..>Ledger : audit', '<....> Ledger : audit']
    .map(tether => source + tuple + tether);
  const result = compileText(actual);
  assert.equal(result.ok, true);
  assert.deepEqual(result.input.edges, compileText(ordinary).input.edges);
  assert.deepEqual(messages(result), [['text-attachment-layout-noop', 4, 19]]);
  assert.deepEqual(result.sourceMap['edges.0.associationClass'], { line: 4, column: 26 });
  for (const renderer of rendererNames) {
    const [left, right] = await Promise.all([render(actual, { renderer }), render(ordinary, { renderer })]);
    assert.deepEqual(left.layout.edges, right.layout.edges);
  }
});

test('glued tether prefixes and marks are distinct from a target letter o', () => {
  for (const [tether, target, attachment, diagnostics] of [
    ['..rightLedger', 'Ledger', undefined, ['text-attachment-layout-noop', 'text-compact-direction']],
    ['.. Review', 'Review', undefined, []],
    ['..Review', 'eview', undefined, ['text-attachment-layout-noop', 'text-compact-direction']],
    ['..owner', 'owner', undefined, []],
    ['..o Ledger', 'Ledger', { node: 'Ledger', endNotation: { target: 'aggregation' } }, []],
    ['..xLedger', 'Ledger', { node: 'Ledger', endNotation: { target: 'non-navigable' } }, []],
    ['..0Ledger', 'Ledger', { node: 'Ledger', interfaces: { target: 'provided' } }, []],
  ]) {
    const result = compileText(source + tuple + tether);
    assert.equal(result.ok, true, tether);
    assert.equal(result.input.edges[0].associationClass, target, tether);
    assert.deepEqual(result.input.edges[0].associationAttachment, attachment, tether);
    assert.deepEqual(result.diagnostics.map(item => item.code), diagnostics, tether);
  }
});

test('a malformed direction points to the written word and the example renders', async () => {
  const bad = compileText(source + tuple + '..diagonal.. Ledger');
  assert.equal(bad.ok, false);
  assert.deepEqual(messages(bad), [['text-syntax', 4, 18]]);
  assert.match(bad.diagnostics[0].message, /Unknown relationship direction "diagonal"/);
  const example = await readFile(new URL('../examples/association-tuple-directions.ink', import.meta.url), 'utf8');
  for (const renderer of rendererNames) {
    const output = await render(example, { renderer });
    assert.match(output.svg, /data-association-class="AuditLog"/);
    assert.match(output.svg, /inspection details/);
  }
});
