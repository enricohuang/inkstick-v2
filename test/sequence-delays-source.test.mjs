import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseSequenceText, render, renderPageFromResult, rendererNames, validate } from '@inkstick/core';

const example = await readFile(new URL('../examples/sequence-delays-source.ink', import.meta.url), 'utf8');
const send = 'Desk -> Tray: Verify receipt';
const reply = 'Tray --> Desk: Confirm custody';
const source = (...lines) => lines.join('\n') + '\n';

for (const [written, label] of [
  ['...', ''], ['....', ''], ['...  ...', ''], ['...Receipt delayed...', 'Receipt delayed'],
  ['.... Receipt delayed ....', '. Receipt delayed .'], ['... "Desk -> Tray" [archive] ...', '"Desk -> Tray" [archive]'],
]) {
  test(`compact delay preserves the label in ${written}`, () => {
    const result = parseSequenceText(source(written, send));
    assert.deepEqual(result.events[0], { type: 'delay', label });
  });
}

test('the expanded delay keeps its alignment and physical caption rows', () => {
  const line = String.raw`  ... Hold for $label\rContinue after authorization ...`;
  const input = source('!procedure $hold($label)', line, send, '!endprocedure', '$hold("approval")');
  const result = compileText(input, { sourceName: 'filing.ink' });
  assert.ok(result.ok);
  assert.deepEqual(result.input.events[0], { type: 'delay', label: 'Hold for approval\rContinue after authorization',
    style: { text: { alignment: 'right' } } });
  const origin = column => ({ line: 2, column, file: 'filing.ink', expansionTrace: [{ line: 5, column: 1, file: 'filing.ink' }] });
  assert.deepEqual(result.sourceMap['events.0'], origin(3));
  assert.deepEqual(result.sourceMap['events.0.style.text.alignment'], origin(line.indexOf(String.raw`\r`) + 1));
  const { line: row, column, file, expansionTrace } = result.sourceMap['events.0.label.$display.1'];
  assert.deepEqual({ line: row, column, file, expansionTrace }, origin(line.indexOf('Continue') + 1));
});

test('a missing closer reports the authored opening dots', () => {
  const result = validate(source('  ... Wait for archival approval', send), { sourceName: 'filing.ink' });
  assert.equal(result.ok, false);
  const [issue] = result.diagnostics;
  assert.equal(issue.code, 'text-syntax');
  assert.match(issue.hint, /caption between/);
  assert.deepEqual(issue.location, { line: 1, column: 3, file: 'filing.ink' });
  const partial = compileText(source(send, '  ... Wait for archival approval'), { sourceName: 'filing.ink' });
  assert.deepEqual(partial.sourceMap['events.0'], { line: 1, column: 1, file: 'filing.ink' });
});

test('only an interaction event can anchor source destruction after a delay', () => {
  const pending = ['participant Desk', 'participant Tray', '... Wait for approval ...'];
  const rejected = compileText(source(...pending, 'destroy Tray'), { sourceName: 'filing.ink' });
  assert.equal(rejected.ok, false);
  assert.match(rejected.diagnostics[0].message, /preceding interaction anchor/);
  assert.deepEqual(rejected.sourceMap['events.0'], { line: 3, column: 1, file: 'filing.ink' });
  const accepted = parseSequenceText(source(...pending, send, 'destroy Tray'));
  assert.deepEqual(accepted.events.map(event => event.type), ['delay', 'message', 'destroy']);
});

for (const renderer of rendererNames) {
  test(`${renderer} renders both compact delay forms from the same canonical events`, async () => {
    const options = { renderer, metadata: false };
    const view = await render(example, options);
    assert.equal(view.svg, (await render(parseSequenceText(example), options)).svg);
    assert.deepEqual(view.layout.rows.filter(row => row.event.type === 'message').map(row => row.number), [7, 8, 9]);
    assert.deepEqual(view.layout.rows.filter(row => row.event.type === 'delay').map(row => row.event.label), [
      '', 'Wait for archival approval\nRetain the signed receipt',
    ]);
    assert.equal(view.layout.executions[0].end, view.layout.rows.at(-1).y);
  });

  test(`${renderer} keeps a compact delay within its ordered group on its logical page`, async () => {
    const text = source(send, 'newpage Archive', 'group Filing', '... Wait for approval ...', reply, 'end');
    const view = await render(text, { renderer });
    assert.equal(renderPageFromResult(view, 1).layout.rows.some(row => row.event.type === 'delay'), false);
    const selected = renderPageFromResult(view, 2).layout;
    assert.equal(selected.rows[0].event.type, 'delay');
    assert.equal(selected.rows[0].delayEnd, selected.rows[1].y);
    assert.ok(selected.rows[0].y >= selected.frames[0].y && selected.rows[0].delayEnd <= selected.frames[0].y + selected.frames[0].height);
  });
}
