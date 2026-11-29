import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileDocumentSet, compileText, extractDiagramMetadata, render, rendererNames, renderPageFromResult } from '@inkstick/core';

const file = 'footboxes.ink';
const compile = source => compileText(source, { sourceName: file });
function model(result) {
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'sequence');
  return result.input;
}
const example = await readFile(new URL('../examples/sequence-footbox-source.ink', import.meta.url), 'utf8');
const message = 'Desk -> Register: Inspect the parcel';

for (const [directive, expected] of [
  ['hide footbox', false], ['show footbox', true], ['HIDE    FOOTBOX', false], ['SHOW\tFOOTBOX', true],
]) {
  test(`lowers ${directive} to the canonical whole-diagram view`, () => {
    const result = compile(`${message}\n  ${directive}`);
    assert.deepEqual(model(result).view, { footbox: expected });
    assert.deepEqual(result.sourceMap.view, { file, line: 2, column: 3 });
    assert.deepEqual(result.sourceMap['view.footbox'], result.sourceMap.view);
  });
}

test('later visibility directives retain the first view location and the latest property location', () => {
  const result = compile(`hide footbox\n${message}\n  show footbox`);
  assert.deepEqual(model(result).view, { footbox: true });
  assert.deepEqual(result.sourceMap.view, { file, line: 1, column: 1 });
  assert.deepEqual(result.sourceMap['view.footbox'], { file, line: 3, column: 3 });
});

test('a bare footbox command is presentation with no occurrences', () => {
  const input = model(compile('hide footbox'));
  assert.deepEqual(input.view, { footbox: false });
  assert.deepEqual(input.events, []);
  assert.equal(input.emptyView, undefined);
});

test('a wrapped footbox command alone describes an intentional empty view', () => {
  const result = compile('@startuml\nhide footbox\n@enduml');
  assert.equal(model(result).emptyView, true);
  assert.deepEqual(result.sourceMap.emptyView, { file, line: 2, column: 1 });
});

test('a whole-diagram footbox setting can follow a logical page break', () => {
  const result = compile(`${message}\nnewpage Confirmed\n  hide footbox`);
  assert.deepEqual(model(result).view, { footbox: false });
  assert.equal(result.input.events[1].type, 'page-break');
  assert.deepEqual(result.sourceMap['view.footbox'], { file, line: 3, column: 3 });
});

test('a note body can mention a footbox directive as literal display text', () => {
  const result = compile('participant Desk\nnote left of Desk\nhide footbox\nend note');
  assert.equal(model(result).events[0].label, 'hide footbox');
  assert.equal(result.input.view, undefined);
});

test('a reference caption can mention a footbox directive as literal display text', () => {
  const result = compile('ref over Desk\nshow footbox\nend ref');
  assert.equal(model(result).events[0].label, 'show footbox');
  assert.equal(result.input.view, undefined);
});

test('an actor named footbox remains a participant when used in a message', () => {
  const input = model(compile('participant footbox\nDesk -> footbox: Inspect the footer'));
  assert.equal(input.events[0].to, 'footbox');
  assert.equal(input.view, undefined);
});

test('each source envelope uses its own whole-diagram view', () => {
  const source = '@startuml first\nhide footbox\nDesk -> Register: Check\n@enduml\n'
    + '@startuml second\nshow footbox\nDesk -> Register: File\n@enduml';
  const result = compileDocumentSet(source, { sourceName: file });
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.deepEqual(result.input.documents.map(document => document.diagram.view), [{ footbox: false }, { footbox: true }]);
});

for (const [statement, tail] of [
  ['hide footbox trailing', 'trailing'], ['  show footbox extra', 'extra'],
]) {
  test(`locates unexpected text after ${statement.trimStart()}`, () => {
    const result = compile(`${message}\n${statement}`);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].message, 'Unexpected text after a whole-element selector.');
    assert.deepEqual(result.diagnostics[0].location, { file, line: 2, column: statement.indexOf(tail) + 1 });
  });
}

for (const renderer of rendererNames) {
  test(`${renderer} omits source footboxes on both selected pages`, async () => {
    const image = await render(example, { renderer, metadata: true });
    for (const number of [1, 2]) {
      const page = renderPageFromResult(image, number);
      assert.doesNotMatch(page.svg, /data-footbox=/);
      assert.match(page.svg, /data-participant="Desk"/);
      assert.deepEqual(extractDiagramMetadata(page.svg).model.view, { footbox: false });
    }
  });

  test(`${renderer} restores the footbox row when a later directive shows it`, async () => {
    const source = example.replace('@enduml', 'show footbox\n@enduml');
    const image = await render(source, { renderer });
    for (const number of [1, 2]) {
      const page = renderPageFromResult(image, number);
      assert.match(page.svg, /data-footbox="Desk"/);
      assert.match(page.svg, /data-footbox="Register"/);
    }
  });
}
