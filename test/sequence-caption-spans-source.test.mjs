import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseSequenceText, render, rendererNames, validate } from '@inkstick/core';

const example = await readFile(new URL('../examples/sequence-caption-spans-source.ink', import.meta.url), 'utf8');
const prefix = 'participant Desk\nparticipant Tray\n';
const sourceName = 'parcel-span.ink';
const body = 'Desk -> Tray: File the parcel';
const pragma = '!pragma sequenceMessageSpan';

for (const [value, span] of [['true', 'diagram'], ['On', 'diagram'], ['FALSE', 'participants'], ['off', 'participants']]) {
  test(`caption pragma ${value} retains its physical value origin`, () => {
    const line = '  ' + pragma + '   ' + value;
    const compiled = compileText(prefix + line + '\n' + body, { sourceName });
    assert.ok(compiled.ok);
    assert.equal(compiled.input.messageLabelSpan, span);
    assert.deepEqual(compiled.sourceMap.messageLabelSpan, { line: 3, column: line.indexOf(value) + 1, file: sourceName });
  });
}

test('the final value applies across preceding logical pages and retains unused participants', () => {
  const kind = parseSequenceText(prefix + 'participant Records\n' + pragma + ' off\n' + body +
    '\nnewpage Archive\nTray -> Desk: Copy\n!pragma teoz true\n' + pragma + ' on');
  assert.equal(kind.messageLabelSpan, 'diagram');
  assert.deepEqual(kind.participants.map(item => item.id), ['Desk', 'Tray', 'Records']);
  assert.equal(kind.events.filter(event => event.type === 'page-break').length, 1);
  assert.equal(kind.view?.unlinked, undefined);
});

for (const token of ['', '"on"', 'true extra']) {
  test(`unrecognized span value ${JSON.stringify(token)} uses the participant fallback`, () => {
    const line = token ? `${pragma} ${token}` : pragma;
    const output = validate(prefix + line + '\n' + body, { sourceName });
    assert.ok(output.ok);
    assert.equal(output.diagram.messageLabelSpan, 'participants');
    assert.deepEqual(output.diagnostics.map(item => [item.code, item.location.line, item.location.column]),
      [['text-pragma-fallback', 3, pragma.length + (token ? 2 : 1)]]);
  });
}

test('the caption pragma stays literal in a note and warns in Class source', () => {
  const model = parseSequenceText(prefix + body + '\nnote over Desk\n' + pragma + ' on\nend note');
  assert.equal(model.messageLabelSpan, undefined);
  assert.equal(model.events.at(-1).label, pragma + ' on');
  const graph = validate('class Desk\n' + pragma + ' on\nclass Tray');
  assert.ok(graph.ok);
  assert.equal(graph.diagram.type, 'class');
  assert.equal(graph.diagnostics[0].code, 'text-pragma-noop');
});

for (const renderer of rendererNames) {
  test(`${renderer} renders compact caption spans through canonical JSON`, async () => {
    const settings = { renderer, metadata: false };
    const checked = parseSequenceText(example);
    const rendered = await render(example, settings);
    assert.equal(checked.messageLabelSpan, 'diagram');
    assert.equal(rendered.svg, (await render(checked, settings)).svg);
    assert.ok(rendered.layout.rows[0].lines[0].length > 90);
  });
}
