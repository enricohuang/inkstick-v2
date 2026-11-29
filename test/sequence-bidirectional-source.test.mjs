import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, exportXmi, parseSequenceText, render, rendererNames } from '@inkstick/core';

const sample = await readFile(new URL('../examples/sequence-bidirectional-source.ink', import.meta.url), 'utf8');
const point = (line, column) => ({ line, column, file: 'receipts.ink' });
for (const [token, fromHead, toHead, kind, dash] of [
  ['<->', 'filled', 'filled', 'sync'],
  ['<---->', 'filled', 'filled', 'reply'],
  ['<<->', 'open', 'filled', 'sync'],
  ['<->>', 'filled', 'open', 'async'],
  ['<<-->>', 'open', 'open', 'async', 'dashed'],
]) {
  test(`compact ${token} selects two heads on one directed Message`, () => {
    const [event] = parseSequenceText('Desk' + token + 'Tray: Verify receipt').events;
    assert.deepEqual([event.from, event.to, event.kind], ['Desk', 'Tray', kind]);
    assert.deepEqual(event.notation, {
      sourceHead: { shape: fromHead }, targetHead: { shape: toHead }, ...(dash && { line: dash }),
    });
  });
}

test('compact head locations survive quoted endpoints and macro expansion', () => {
  const body = '  {sent} "Front Desk" <<-->> "Archive Tray": File the receipt';
  const input = ['!procedure $send()', body, '!endprocedure', '$send()', '{sent}<->{sent}: Approval instant'].join('\n');
  const result = compileText(input, { sourceName: 'receipts.ink' });
  assert.ok(result.ok);
  const at = column => ({ ...point(2, column), expansionTrace: [point(4, 1)] });
  assert.deepEqual(result.sourceMap['events.0.anchor'], at(body.indexOf('{sent}') + 1));
  assert.deepEqual(result.sourceMap['events.0.from'], at(body.indexOf('"Front Desk"') + 1));
  assert.deepEqual(result.sourceMap['events.0.notation.sourceHead.shape'], at(body.indexOf('<<') + 1));
  assert.deepEqual(result.sourceMap['events.0.notation.targetHead.shape'], at(body.indexOf('>>') + 1));
  assert.equal(result.input.events[1].type, 'duration');
});

test('the malformed head is reported at the local arrow token', () => {
  const line = '  Desk <-->>> Tray: File the receipt';
  const result = compileText(line, { sourceName: 'receipts.ink' });
  assert.equal(result.ok, false);
  const [finding] = result.diagnostics;
  assert.equal(finding.code, 'text-syntax');
  assert.deepEqual(finding.location, point(1, line.indexOf('<') + 1));
  assert.match(finding.message, /repeated arrow head/);
  assert.ok(finding.hint);
});

test('an execution shortcut retains the caption field from its source message', () => {
  const line = String.raw`Desk <-> Tray++: Verify receipt\nFile the receipt`;
  const result = compileText(line, { sourceName: 'receipts.ink' });
  assert.ok(result.ok);
  assert.equal(result.input.events[1].type, 'activate');
  assert.deepEqual(result.sourceMap['events.1.label'], result.sourceMap['events.0.label']);
  assert.deepEqual(result.sourceMap['events.1.label.$display.1'], result.sourceMap['events.0.label.$display.1']);
});

for (const renderer of rendererNames) {
  test(`${renderer} draws both heads while numbering and XMI record one Message per line`, async () => {
    const model = parseSequenceText(sample);
    const options = { renderer, metadata: false };
    const view = await render(sample, options);
    assert.equal(view.svg, (await render(model, options)).svg);
    assert.deepEqual(view.layout.rows.map(row => row.number), [7, 8, 9]);
    assert.equal(exportXmi(model).messageCount, 3);
    assert.equal((view.svg.match(/data-source-marker=/g) ?? []).length, 3);
  });
}
