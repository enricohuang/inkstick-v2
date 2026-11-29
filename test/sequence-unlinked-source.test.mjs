import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, extractDiagramMetadata, render, rendererNames, renderPageFromResult, validate } from '@inkstick/core';

const file = 'visibility.ink';
const compile = source => compileText(source, { sourceName: file });
const example = await readFile(new URL('../examples/sequence-unlinked-source.ink', import.meta.url), 'utf8');
const request = 'Desk -> Register: Check';
const initial = 'participant Desk\nparticipant Archive\nparticipant Register';
function model(result) {
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'sequence');
  return result.input;
}

for (const [directive, expected] of [
  ['hide unlinked', 'hide'], ['show unlinked', 'show'], ['HIDE    UNLINKED', 'hide'], ['SHOW\tUNLINKED', 'show'],
]) {
  test(`lowers ${directive} to the canonical visibility option`, () => {
    const result = compile(`${request}\n  ${directive}`);
    assert.deepEqual(model(result).view, { unlinked: expected });
    assert.deepEqual(result.sourceMap['view.unlinked'], { file, line: 2, column: 3 });
  });
}

test('unlinked and footbox directives retain independent settings and locations', () => {
  const result = compile(`hide footbox\n${request}\n  show unlinked\n    hide unlinked`);
  assert.deepEqual(model(result).view, { footbox: false, unlinked: 'hide' });
  assert.deepEqual(result.sourceMap.view, { file, line: 1, column: 1 });
  assert.deepEqual(result.sourceMap['view.footbox'], { file, line: 1, column: 1 });
  assert.deepEqual(result.sourceMap['view.unlinked'], { file, line: 4, column: 5 });
});

test('a wrapped selector alone describes an intentional empty view', () => {
  const result = compile('@startuml\nhide unlinked\n@enduml');
  assert.equal(model(result).emptyView, true);
  assert.deepEqual(result.sourceMap.emptyView, { file, line: 2, column: 1 });
});

test('a selector keeps declared participants in the canonical model', () => {
  const input = model(compile(`${initial}\nhide unlinked\n${request}`));
  assert.deepEqual(input.participants.map(participant => participant.id), ['Desk', 'Archive', 'Register']);
});

test('a note body preserves literal unlinked selector text', () => {
  const input = model(compile('participant Desk\nnote over Desk\nhide unlinked\nend note'));
  assert.equal(input.events[0].label, 'hide unlinked');
  assert.equal(input.view, undefined);
});

test('a reference body preserves literal unlinked selector text', () => {
  const input = model(compile('participant Desk\nref over Desk\nshow unlinked\nend ref'));
  assert.equal(input.events[0].label, 'show unlinked');
  assert.equal(input.view, undefined);
});

test('a malformed unlinked selector points to the extra field', () => {
  const result = compile(`${request}\n   hide unlinked extra`);
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].message, 'Unexpected text after a whole-element selector.');
  assert.deepEqual(result.diagnostics[0].location, { file, line: 2, column: 18 });
  const declared = compile('   hide unlinked extra\nparticipant Desk');
  assert.equal(declared.ok, false);
  assert.equal(declared.diagnostics[0].message, 'Unknown sequence visibility area or trailing text.');
  assert.deepEqual(declared.diagnostics[0].location, { file, line: 1, column: 9 });
  const styled = compile(`<style>\nparticipant {\n  FontColor blue\n}\n</style>\n${request}\nhide unlinked extra`);
  assert.equal(styled.ok, false);
  assert.equal(styled.diagnostics[0].message, 'Unexpected text after a whole-element selector.');
  assert.deepEqual(styled.diagnostics[0].location, { file, line: 7, column: 15 });
});

test('a selector inside an operand applies to the full Sequence', () => {
  const result = compile(`${initial}\n${request}\nopt Approved\nhide unlinked\nend`);
  assert.deepEqual(model(result).view, { unlinked: 'hide' });
  assert.deepEqual(result.input.events[1].operands[0].events, []);
  assert.deepEqual(result.sourceMap['view.unlinked'], { file, line: 6, column: 1 });
});

test('validation locates a selector that leaves no visible participants', () => {
  const result = validate('participant Desk\n  hide unlinked');
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].code, 'sequence-empty-view');
  assert.deepEqual(result.diagnostics[0].location, { line: 2, column: 3 });
});

test('an across note keeps full canonical coverage in compact source', () => {
  const input = model(compile(`${initial}\nhide unlinked\n${request}\nnote across: Verify the receipt`));
  assert.deepEqual(input.events[1].over, ['Desk', 'Archive', 'Register']);
});

test('an explicit side note counts its participant among visible Lifelines', async () => {
  const source = `${initial}\nhide unlinked\n${request}\nnote right of Archive: Verify carrier`;
  const image = await render(source);
  assert.deepEqual(image.layout.lifelines.map(line => line.participant.id), ['Desk', 'Archive', 'Register']);
});

for (const renderer of rendererNames) {
  test(`${renderer} shows the linked roster on both selected pages`, async () => {
    const image = await render(example, { renderer, metadata: true });
    for (const number of [1, 2]) {
      const page = renderPageFromResult(image, number);
      assert.deepEqual(page.layout.lifelines.map(line => line.participant.id), ['Desk', 'Register']);
      assert.match(page.svg, /data-participant="Register"/);
      assert.doesNotMatch(page.svg, /data-(?:participant|footbox)="Archive"/);
      assert.deepEqual(extractDiagramMetadata(page.svg).model.participants.map(participant => participant.id),
        ['Desk', 'Archive', 'Register']);
    }
  });

  test(`${renderer} restores the authored roster when a later directive shows unlinked participants`, async () => {
    const source = example.replace('@enduml', 'show unlinked\n@enduml');
    const image = await render(source, { renderer });
    assert.deepEqual(image.layout.lifelines.map(line => line.participant.id), ['Desk', 'Archive', 'Register']);
  });
}
