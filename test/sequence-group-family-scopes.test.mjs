import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { compileText, parseText, render, rendererNames } from '@inkstick/core';

const source = await readFile(new URL('../examples/sequence-group-family-scopes.ink', import.meta.url), 'utf8');
const group = 'group Voucher\nLibrary -> Desk: Confirm\nend';
const style = (selector, field) => '<style>\n' + selector + ' {\n' + field + '\n}\n</style>\n';

test('global Group paint lowers to structural and Sequence roles with a family override', async () => {
  const model = parseText(source);
  assert.equal(model.styleRules[0].selector.kind, 'group');
  assert.equal(model.styleRules[0].selector.target, 'node');
  assert.equal(model.styleRules[1].selector.diagram, 'sequence');
  for (const renderer of rendererNames) {
    const { layout } = await render(model, { renderer });
    const [frame, partition] = layout.frames;
    assert.equal(frame.style.background, 'honeydew');
    assert.equal(frame.style.cornerRadius, 10);
    assert.equal(frame.headerStyle.background, 'ivory');
    assert.equal(partition.style, undefined);
  }
});

test('the nested Group header retains its selector under a root and family', () => {
  const model = parseText('<style>\nroot { sequenceDiagram { group { header { FontSize 22 } } } }\n</style>\n' + group);
  assert.deepEqual(model.styleRules.map(({ selector, style }) => [selector.target, selector.diagram, style.text.size]),
    [['frame-header', 'sequence', 22]]);
});

test('a global Group shadow is checked only where the scope has an active shape', () => {
  const invalid = style('group', 'Shadowing malformed');
  const active = compileText(invalid + group);
  const unused = compileText(invalid + 'class Desk');
  assert.deepEqual(active.diagnostics.map(d => [d.code, d.location.line, d.location.column]), [['text-syntax', 3, 1]]);
  assert.deepEqual(unused.diagnostics.map(d => [d.code, d.location.line, d.location.column]), [['text-style-noop', 3, 1]]);
  assert.equal(unused.input.styleRules.length, 2);
});
