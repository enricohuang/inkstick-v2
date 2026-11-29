import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseSequenceText, render, rendererNames, validate } from '@inkstick/core';

const example = await readFile(new URL('../examples/sequence-caption-alignment-source.ink', import.meta.url), 'utf8');
const prefix = 'participant Desk\nparticipant Tray\n';
const message = 'Desk -> Tray: Verify the signed copy';
const options = { sourceName: 'receipt.ink' };

for (const [token, row, placement] of [
  ['left', 'left', 'left'], ['center', 'center', 'center'], ['RIGHT', 'right', 'right'], ['direction', 'left', 'source'],
]) {
  test(`legacy ${token} records the caption block and row choices with an exact value origin`, () => {
    const setting = `skinparam sequenceMessageAlign ${token}`;
    const compiled = compileText(prefix + setting + '\n' + message, options);
    assert.ok(compiled.ok);
    assert.deepEqual(compiled.input.styleRules, [{ selector: { target: 'message', diagram: 'sequence', cascade: 'source-order' },
      style: { text: { alignment: row }, messageLabelAlignment: placement } }]);
    assert.deepEqual(compiled.sourceMap['styleRules.0.style.messageLabelAlignment'],
      { line: 3, column: setting.lastIndexOf(token) + 1, file: 'receipt.ink' });
  });
}

test('a late scoped or CSS alignment keeps the earlier canonical rules in source order', () => {
  const body = [message, 'skinparam sequence {', '  MessageAlign left', '}', '<style>', 'sequenceDiagram {',
    '  arrow {', '    HorizontalAlignment reverseDirection', '  }', '}', '</style>'].join('\n');
  const compiled = compileText(prefix + body, options);
  assert.ok(compiled.ok);
  assert.deepEqual(compiled.input.styleRules.map(rule => rule.style.messageLabelAlignment), ['left', 'target']);
  assert.deepEqual(compiled.sourceMap['styleRules.1.style.messageLabelAlignment'], { line: 10, column: 1, file: 'receipt.ink' });
});

test('legacy reverseDirection and a quoted value select the native fallback', () => {
  for (const [name, text] of [['reverseDirection', /uses the left fallback/], ['"left"', /selects the native left fallback/]]) {
    const body = `skinparam sequenceMessageAlign ${name}\n` + message;
    const compiled = validate(prefix + body, options);
    assert.ok(compiled.ok);
    assert.equal(compiled.diagram.styleRules[0].style.messageLabelAlignment, 'left');
    assert.equal(compiled.diagnostics[0].location.column, body.indexOf(name) + 1);
    assert.match(compiled.diagnostics[0].message, text);
  }
});

test('a qualified alignment keeps its warning and supplies no message rule', () => {
  const line = 'skinparam sequenceMessageAlign<<Dock>> right';
  const compiled = validate(prefix + line + '\n' + message, options);
  assert.ok(compiled.ok);
  assert.equal(compiled.diagram.styleRules, undefined);
  assert.equal(compiled.diagnostics[0].location.column, line.indexOf('right') + 1);
  assert.match(compiled.diagnostics[0].message, /no native alignment effect/);
});

for (const renderer of rendererNames) {
  test(`${renderer} renders the compact alignment through the same canonical rule`, async () => {
    const settings = { renderer, metadata: false };
    const model = parseSequenceText(example);
    const drawing = await render(example, settings);
    assert.equal(drawing.svg, (await render(model, settings)).svg);
    assert.deepEqual(drawing.layout.rows.map(row => row.event.style.messageLabelAlignment), ['source', 'source', 'source']);
    assert.deepEqual(drawing.layout.rows.map(row => row.event.from), ['Desk', 'Tray', 'Desk']);
  });
}
