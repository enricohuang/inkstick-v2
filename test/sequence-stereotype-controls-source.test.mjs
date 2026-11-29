import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { compileText, extractDiagramMetadata, render, rendererNames, renderPageFromResult } from '@inkstick/core';

const file = 'captions.ink';
const compile = source => compileText(source, { sourceName: file });
const example = await readFile(new URL('../examples/sequence-stereotype-controls-source.ink', import.meta.url), 'utf8');
const selector = 'skinparam stereotypePosition';
const participant = 'participant Desk <<operator>>';
function model(result) {
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'sequence');
  return result.input;
}

for (const [value, expected] of [['bottom', 'bottom'], ['TOP', 'top']]) {
  test(`lowers stereotypePosition ${value} into the participant view`, () => {
    const result = compile(`  ${selector} ${value}\n${participant}`);
    assert.deepEqual(model(result).view, { stereotypePosition: expected });
    assert.deepEqual(result.sourceMap['view.stereotypePosition'], { file, line: 1, column: 3 });
    assert.deepEqual(result.sourceMap.view, { file, line: 1, column: 3 });
  });
}

test('the final placement before the first participant wins and carries its origin', () => {
  const result = compile(`${selector} top\n  ${selector} bottom\n${participant}`);
  assert.deepEqual(model(result).view, { stereotypePosition: 'bottom' });
  assert.deepEqual(result.sourceMap.view, { file, line: 2, column: 3 });
});

test('visibility retains its source origin independently of the placement', () => {
  const result = compile(`${selector} bottom\n  hide stereotype\n${participant}`);
  assert.deepEqual(model(result).view, { stereotypes: false, stereotypePosition: 'bottom' });
  assert.deepEqual(result.sourceMap.view, { file, line: 2, column: 3 });
  assert.deepEqual(result.sourceMap['view.stereotypePosition'], { file, line: 1, column: 1 });
});

for (const before of [participant, 'Desk -> Register: Count', 'activate Desk', 'note over Desk: Record']) {
  test(`placement is fixed after ${before}`, () => {
    const result = compile(`${before}\n  ${selector} bottom`);
    assert.equal(model(result).view, undefined);
    const [warning] = result.diagnostics;
    assert.equal(warning.code, 'sequence-stereotype-position-late');
    assert.equal(warning.path, 'view.stereotypePosition');
    assert.deepEqual(warning.location, { file, line: 2, column: 3 });
  });
}

test('a quoted position uses the native top fallback and records the setting', () => {
  const result = compile(`${selector} "bottom"\n${participant}`);
  assert.deepEqual(model(result).view, { stereotypePosition: 'top' });
  assert.equal(result.diagnostics[0].code, 'text-style-noop');
});

test('an invalid late value preserves the earlier placement and both warnings', () => {
  const result = compile(`${selector} bottom\n${participant}\n${selector} center`);
  assert.deepEqual(model(result).view, { stereotypePosition: 'bottom' });
  assert.deepEqual(result.diagnostics.map(({ code }) => code), ['text-style-noop', 'sequence-stereotype-position-late']);
});

test('a missing position uses the shared skinparam syntax error', () => {
  const result = compile(`${participant}\n  ${selector}`);
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].message, 'A skinparam property needs a value; blocks need separate closing lines.');
  assert.deepEqual(result.diagnostics[0].location, { file, line: 2, column: 3 });
});

test('a wrapped placement alone describes an empty view and records its presentation origin', () => {
  const result = compile(`@startuml\n${selector} bottom\n@enduml`);
  const input = model(result);
  assert.equal(input.emptyView, true);
  assert.equal(input.view, undefined);
  assert.deepEqual(result.sourceMap.emptyView, { file, line: 2, column: 1 });
});

test('the singular hide selector preserves stereotype captions in canonical JSON', () => {
  const result = compile(`hide stereotype\n${participant}`);
  assert.deepEqual(model(result).view, { stereotypes: false });
  assert.deepEqual(result.input.participants[0].stereotypes, ['operator']);
  assert.deepEqual(result.sourceMap['view.stereotypes'], { file, line: 1, column: 1 });
});

test('the plural show selector restores visibility and retains its latest location', () => {
  const result = compile(`hide stereotype\n${participant}\n  show stereotypes`);
  assert.deepEqual(model(result).view, { stereotypes: true });
  assert.deepEqual(result.sourceMap['view.stereotypes'], { file, line: 3, column: 3 });
  assert.deepEqual(result.sourceMap.view, { file, line: 1, column: 1 });
});

test('a wrapped visibility selector alone can describe an empty view', () => {
  const result = compile('@startuml\nhide stereotypes\n@enduml');
  assert.equal(model(result).emptyView, true);
  assert.deepEqual(result.input.view, { stereotypes: false });
});

test('a contextual trailing selector points to the malformed area', () => {
  const result = compile(`hide stereotypes trailing\n${participant}`);
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].message, 'Unknown sequence visibility area or trailing text.');
  assert.deepEqual(result.diagnostics[0].location, { file, line: 1, column: 6 });
});

for (const renderer of rendererNames) {
  test(`${renderer} positions source stereotypes below names on both selected pages`, async () => {
    const image = await render(example, { renderer, metadata: true });
    for (const page of [1, 2]) {
      const { svg } = renderPageFromResult(image, page);
      const doc = new DOMParser().parseFromString(svg, 'image/svg+xml');
      const group = Array.from(doc.getElementsByTagName('g')).find(node => node.getAttribute('data-participant') === 'Desk');
      const y = new Map(Array.from(group.getElementsByTagName('text')).map(node => [node.textContent, Number(node.getAttribute('y'))]));
      assert.ok(y.get('Dispatch clerk') < y.get('«sender»'));
      assert.deepEqual(extractDiagramMetadata(svg).model.view, { stereotypePosition: 'bottom' });
    }
    const hiding = await render(example.replace('@enduml', 'hide stereotype\n@enduml'), { renderer, metadata: false });
    assert.doesNotMatch(hiding.svg, />«sender»</);
  });
}
