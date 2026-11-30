import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { compileText, NodeNameIndex, render, rendererNames } from '@inkstick/core';

const source = readFileSync(new URL('../examples/source-qualified-member-controls.ink', import.meta.url), 'utf8');

test('lexical and qualified member controls target distinct canonical IDs and retain source columns', () => {
  const result = compileText(source);
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  const names = new NodeNameIndex(result.input.nodes);
  assert.deepEqual(result.input.viewRules.map(({ selector, area }) => [selector.value, area]), [
    [names.find(['Dispatch', 'Parcel'])[0].id, 'operations'],
    [names.find(['Receiving', 'Parcel'])[0].id, 'attributes'],
  ]);
  assert.deepEqual(result.sourceMap['viewRules.0.selector.value'], { line: 14, column: 8 });
  assert.deepEqual(result.sourceMap['viewRules.1.selector.value'], { line: 16, column: 6 });
});

test('qualified member selectors diagnose an ambiguous short or unquoted absolute name at its source', () => {
  const beforeLink = source.slice(0, source.lastIndexOf('Receiving.Parcel -->'));
  const ambiguous = compileText(beforeLink + 'hide Parcel attributes\n@enduml');
  assert.equal(ambiguous.ok, false);
  assert.equal(ambiguous.diagnostics[0].message, 'Ambiguous view target "Parcel".');
  assert.deepEqual(ambiguous.diagnostics[0].location, { line: 17, column: 6 });
  const absolute = compileText(beforeLink + 'hide .Receiving.Parcel methods\n@enduml');
  assert.equal(absolute.ok, false);
  assert.deepEqual(absolute.diagnostics[0].location, { line: 17, column: 24 });
});

test('a quoted member selector uses the current namespace separator', () => {
  const result = compileText('set separator ::\nclass Receiving::Parcel\nhide "::Receiving::Parcel" attributes');
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.viewRules[0].selector.value, 'Parcel');
});

for (const renderer of rendererNames) {
  test(renderer + ' measures only the visible rows on each classifier', async () => {
    const { svg } = await render(source, { renderer });
    assert.match(svg, /accept\(\)/);
    assert.match(svg, /dispatchRoute/);
    assert.doesNotMatch(svg, /receivingBin|send\(\)/);
  });
}
