import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileText, parseDiagram, parseText, renderSvg, validate } from '@inkstick/core';

const fixtureUrl = new URL('../examples/', import.meta.url);
const text = await readFile(new URL('class.ink', fixtureUrl), 'utf8');
const json = JSON.parse(await readFile(new URL('class.json', fixtureUrl), 'utf8'));

test('the Class text and JSON examples produce identical models and SVG', async () => {
  assert.deepEqual(parseText(text), parseDiagram(json));
  assert.equal(await renderSvg(text), await renderSvg(json));
});

test('reversing the text arrow preserves model direction and remaps physical locations', () => {
  const compiled = compileText('\uFEFF@startuml\r\nclass Article\r\nclass Entry\r\n  Entry <|-- Article\r\n@enduml');
  assert.equal(compiled.ok, true);
  assert.deepEqual(compiled.input.edges, [{
    from: 'Article', to: 'Entry', kind: 'generalization', layout: { direction: 'up', priority: 'normal' },
  }]);
  assert.deepEqual(compiled.sourceMap['edges.0.from'], { line: 4, column: 14 });
  assert.deepEqual(compiled.sourceMap['edges.0.to'], { line: 4, column: 3 });
});

test('text authoring reports canonical and physical locations for semantic errors', () => {
  const source = 'diagram class\n  class Article\n  Article --|> Article\n';
  const result = validate(source);
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].code, 'self-generalization');
  assert.equal(result.diagnostics[0].path, 'edges.0');
  assert.deepEqual(result.diagnostics[0].location, { line: 3, column: 3 });
  assert.equal(result.diagnostics[0].sourceLine, '  Article --|> Article');
});

test('malformed declarations and unsupported Class statements have actionable diagnostics', () => {
  const missingName = compileText('diagram class\n  class ');
  assert.equal(missingName.ok, false);
  assert.equal(missingName.diagnostics[0].code, 'text-syntax');
  assert.deepEqual(missingName.diagnostics[0].location, { line: 2, column: 8 });
  assert.ok(missingName.diagnostics[0].hint);
  const unsupported = compileText('diagram class\n!include module.iuml');
  assert.equal(unsupported.diagnostics[0].code, 'text-unsupported');
});
