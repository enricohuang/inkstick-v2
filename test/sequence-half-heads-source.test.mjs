import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseSequenceText, render, rendererNames } from '@inkstick/core';

const example = await readFile(new URL('../examples/sequence-half-heads-source.ink', import.meta.url), 'utf8');
const backslash = String.fromCharCode(92);
const point = (line, column) => ({ line, column, file: 'receipt.ink' });
for (const [token, from, to, kind, shape, half, line] of [
  ['-/', 'Desk', 'Tray', 'sync', 'filled', 'bottom'],
  ['-' + backslash, 'Desk', 'Tray', 'sync', 'filled', 'top'],
  ['--//', 'Desk', 'Tray', 'async', 'open', 'bottom', 'dashed'],
  ['/-', 'Tray', 'Desk', 'sync', 'filled', 'top'],
  [backslash + '-', 'Tray', 'Desk', 'sync', 'filled', 'bottom'],
  ['//--', 'Tray', 'Desk', 'async', 'open', 'top', 'dashed'],
  ['----/', 'Desk', 'Tray', 'reply', 'filled', 'bottom'],
]) {
  test(`compact ${token} binds its wing to the semantic receiving end`, () => {
    const [message] = parseSequenceText(`Desk ${token} Tray: Verify the signed copy`).events;
    assert.deepEqual([message.from, message.to, message.kind], [from, to, kind]);
    assert.deepEqual(message.notation, { targetHead: { shape, half }, ...(line && { line }) });
  });
}

test('mixed full and partial heads retain the authored shape and wing locations', () => {
  const line = '  Desk /-->> Tray: Verify the signed copy';
  const parsed = compileText(line, { sourceName: 'receipt.ink' });
  assert.ok(parsed.ok);
  assert.deepEqual(parsed.input.events[0].notation, {
    sourceHead: { shape: 'filled', half: 'top' }, targetHead: { shape: 'open' }, line: 'dashed',
  });
  assert.deepEqual(parsed.sourceMap['events.0.notation.sourceHead.half'], point(1, line.indexOf('/') + 1));
  assert.deepEqual(parsed.sourceMap['events.0.notation.targetHead.shape'], point(1, line.indexOf('>') + 1));
  assert.deepEqual(parsed.sourceMap['events.0.notation.line'], point(1, line.indexOf('-') + 1));
});

test('mixed slash and backslash within one head are a located arrow error', () => {
  const line = '  Desk -/' + backslash + ' Tray: Verify the signed copy';
  const parsed = compileText(line, { sourceName: 'receipt.ink' });
  assert.equal(parsed.ok, false);
  assert.deepEqual(parsed.diagnostics[0].location, point(1, line.indexOf('-') + 1));
  assert.match(parsed.diagnostics[0].message, /Malformed mixed or repeated arrow head/);
});

for (const renderer of rendererNames) {
  test(`${renderer} renders the compact wings through the same measured JSON model`, async () => {
    const options = { renderer, metadata: false };
    const model = parseSequenceText(example);
    const drawing = await render(example, options);
    assert.equal(drawing.svg, (await render(model, options)).svg);
    assert.deepEqual([...drawing.svg.matchAll(/data-target-half="(top|bottom)"/g)].map(match => match[1]),
      ['top', 'top', 'bottom']);
    assert.deepEqual(drawing.layout.rows.map(row => row.event.from), ['Desk', 'Tray', 'Tray']);
  });
}
