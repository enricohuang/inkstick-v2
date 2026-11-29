import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, render, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/classifier-source-spots.ink', import.meta.url), 'utf8');

test('the last authored classifier spot leaves earlier captions in their written order', () => {
  const result = compileText(example);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  const [audit, record] = result.input.nodes;
  assert.deepEqual(audit.spot, { label: 'Q', color: '#eba77e' });
  assert.equal(audit.stereotype, 'checked');
  assert.deepEqual(record.spot, { label: 'B', color: '#dfebc2' });
  assert.deepEqual(record.stereotypes, ['archived']);
  assert.equal(record.classifierNotation, 'record');
  assert.deepEqual(result.sourceMap['nodes.0.spot'], { line: 2, column: 30 });
  assert.equal(result.sourceMap['nodes.1.stereotypes.0'].line, 3);
});

test('a malformed spot color is located and a parenthesized label remains literal', () => {
  const unknown = compileText('class Record <<(C,inkstick_unknown) signed>>');
  assert.equal(unknown.ok, false);
  assert.equal(unknown.diagnostics[0].message, 'Unknown classifier spot color.');
  assert.deepEqual(unknown.diagnostics[0].location, { line: 1, column: 19 });
  const literal = compileText('class Record <<(Review notes)>>');
  assert.ok(literal.ok, JSON.stringify(literal.diagnostics));
  assert.equal(literal.input.nodes[0].stereotype, '(Review notes)');
  assert.equal(literal.input.nodes[0].spot, undefined);
});

for (const renderer of rendererNames) {
  test(`${renderer} uses the authored Class and Record spot paint`, async () => {
    const { svg } = await render(example, { renderer });
    assert.ok(svg.includes('data-classifier-spot="Case" data-spot-label="Q"'));
    assert.ok(svg.includes('data-classifier-spot="Record" data-spot-label="B"'));
    assert.ok(svg.includes('#dfebc2'));
    assert.ok(svg.includes('archived'));
  });
}
