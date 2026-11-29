import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseText, render, rendererNames } from '@inkstick/core';

const classSource = await readFile(new URL('../examples/graph-tagged-source.ink', import.meta.url), 'utf8');
const portSource = await readFile(new URL('../examples/graph-port-view-source.ink', import.meta.url), 'utf8');

test('compact tags keep physical spans on Class declarations and view operands', () => {
  const result = compileText(classSource);
  assert.equal(result.ok, true);
  assert.deepEqual(result.input.nodes.map(node => node.tags), [['active'], ['active', 'service'], ['internal'], ['archive']]);
  assert.deepEqual(result.input.viewRules.map(({ selector }) => selector), [
    { kind: 'tag', value: 'internal' }, { kind: 'unlinked' }, { kind: 'tag', value: 'archive' },
  ]);
  assert.deepEqual(result.sourceMap['nodes.1.tags.1'], { line: 5, column: 27 });
  assert.deepEqual(result.sourceMap['viewRules.2.selector.value'], { line: 12, column: 9 });
  const invalid = compileText('class Intake $\nclass Board');
  assert.equal(invalid.ok, false);
  assert.deepEqual(invalid.diagnostics[0].location, { line: 1, column: 14 });
});

test('plain Port aliases lower to owner and Port IDs with the written operand span', () => {
  const result = compileText(portSource);
  assert.equal(result.ok, true);
  assert.deepEqual(result.input.viewRules[1].selector, { kind: 'port', owner: 'Desk', value: 'batch' });
  assert.deepEqual(result.sourceMap['viewRules.1.selector.owner'], { line: 13, column: 8 });
  const sequence = parseText('participant A\nparticipant B\nparticipant Idle\nA -> B\nhide @unlinked');
  assert.equal(sequence.type, 'sequence');
  assert.deepEqual(sequence.view, { unlinked: 'hide' });
});

for (const renderer of rendererNames) {
  test(`${renderer} draws a tagged Class view and the selected Port roster`, async () => {
    const options = { renderer, metadata: false };
    const classes = await render(classSource, options);
    assert.equal(classes.svg, (await render(parseText(classSource), options)).svg);
    assert.match(classes.svg, /Archive/);
    assert.doesNotMatch(classes.svg, /Draft/);
    const ports = await render(portSource, options);
    assert.match(ports.svg, /data-port-owner="Desk" data-port="send"/);
    assert.doesNotMatch(ports.svg, /diagnostics|data-port="batch"/);
    assert.match(ports.svg, /file receipt/);
  });
}
