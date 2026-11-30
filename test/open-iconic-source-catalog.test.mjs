import assert from 'node:assert/strict';
import test from 'node:test';
import { compileText, openIconicNames, render, rendererNames, validate } from '@inkstick/core';

test('a standalone Open Iconic listing lowers to one attributed canonical table', () => {
  const result = compileText('@startuml\n  listopeniconic\n@enduml');
  assert.equal(result.ok, true);
  assert.equal(result.input.title, 'Open Iconic · 223 icons');
  assert.match(result.input.caption.text, /Copyright © 2014 Waybury · MIT/);
  const names = [...result.input.legend.text.matchAll(/<&([^>]+)>/g)].map(match => match[1]);
  assert.deepEqual(names, openIconicNames);
  assert.equal(result.input.legend.text.split('\n').length, 28);
  assert.deepEqual(result.sourceMap.$, { line: 2, column: 3 });
  assert.deepEqual(result.sourceMap['legend.text'], { line: 2, column: 3 });
});

test('catalog arguments are diagnosed and ordinary participant names remain usable', () => {
  const extra = validate('listopeniconic wifi');
  assert.equal(extra.ok, true);
  assert.equal(extra.diagnostics[0].code, 'text-icon-catalog-argument-noop');
  const mixed = validate('listopeniconic\nclass Dock');
  assert.equal(mixed.ok, false);
  assert.equal(mixed.diagnostics[0].message, 'The icon catalog requires a standalone document.');
  assert.equal(mixed.diagnostics[0].location.line, 2);
  const interaction = compileText('listopeniconic -> Dock: ready');
  assert.equal(interaction.ok, true);
  assert.deepEqual(interaction.input.participants.map(row => row.id), ['listopeniconic', 'Dock']);
});

for (const renderer of rendererNames) {
  test(`${renderer} renders each catalog icon and the upstream attribution`, async () => {
    const { svg } = await render('listopeniconic', { renderer, metadata: false });
    const names = [...svg.matchAll(/data-icon="([^"]+)"/g)].map(match => match[1]).sort();
    assert.deepEqual(names, openIconicNames);
    assert.match(svg, /Copyright © 2014 Waybury/);
  });
}
