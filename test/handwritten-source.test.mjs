import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileDocumentSet, compileText, compileTextAsync, createMemoryIncludeResolver, render, rendererNames } from '@inkstick/core';

const fixture = await readFile(new URL('../examples/source-handwritten-class.ink', import.meta.url), 'utf8');

test('the option is a preprocessor side effect within a Class compartment', async () => {
  const result = compileText(fixture);
  assert.equal(result.ok, true);
  assert.deepEqual(result.input.nodes[0].attributes.map(item => item.name), ['reference', 'sealed']);
  assert.equal(result.input.exportOptions.handwritten, true);
  assert.deepEqual(result.sourceMap['exportOptions.handwritten'], { line: 4, column: 23 });
  assert.equal(result.preprocessed.handwrittenOptionDirectives.length, 1);
  assert.doesNotMatch(result.preprocessed.source, /!option/);
  const same = fixture.replace('  !option handwritten true\n', '');
  for (const renderer of rendererNames) {
    const [authored, plain] = await Promise.all([render(fixture, { renderer }), render(same, { renderer })]);
    assert.deepEqual(authored.layout, plain.layout);
    assert.match(authored.svg, /confirms loading/);
  }
});

test('ordered options retain raw span into local include and quote warnings', async () => {
  const include = createMemoryIncludeResolver({ 'loading/pen.ink': '   !option HANDWRITTEN false "true' });
  const source = '!option handwritten false\n!include pen.ink\nclass SealRecord\n';
  const result = await compileTextAsync(source, { sourceName: 'loading/manifest.ink', include: async request => include(request) });
  assert.equal(result.ok, true);
  assert.equal(result.input.exportOptions.handwritten, true);
  const warning = result.diagnostics.find(row => row.code === 'text-option-value');
  assert.equal(warning.location.file, 'loading/pen.ink');
  assert.equal(warning.location.line, 1);
  assert.match(warning.sourceLine, /HANDWRITTEN false/);
  assert.equal(warning.expansionTrace[0].file, 'loading/manifest.ink');
  const bad = compileText('!Option handwritten true\nclass SealRecord');
  assert.equal(bad.ok, false);
  assert.match(bad.diagnostics[0].message, /lowercase spelling/);
});

test('each envelope owns its drawing preference and definition options become receipts', () => {
  const packet = [
    '@startuml sketch', '!option handwritten', 'class Parcel', '@enduml',
    '@startdef definition', '!option handwritten true', 'class Receipt', '@enddef',
    '@startuml smooth', '!option handwritten TRUE false', 'class Ledger', '@enduml',
  ].join('\n');
  const result = compileDocumentSet(packet);
  assert.equal(result.ok, true);
  assert.deepEqual(result.input.documents.map(row => row.diagram.exportOptions?.handwritten), [true, undefined, false]);
  const warning = result.diagnostics.find(row => row.code === 'text-definition-option-noop');
  assert.equal(warning.location.line, 6);
  assert.equal(warning.path, 'documents.1.diagram');
});
