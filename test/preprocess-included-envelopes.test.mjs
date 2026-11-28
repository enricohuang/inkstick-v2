import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMemoryIncludeResolver, preprocessText } from '@inkstick/core';

const bundle = {
  'lib/packer.ink': [
    'File preamble',
    '@startuml(id=prior) prior-note', 'class Prior', '@enduml',
    '/// @startuml(id=dispatch) "Outdoor route"', '///   class Locker', '/// @enduml',
  ].join('\n'),
  'lib/fragments.ink': [
    '/// @startuml', '/// !startsub part', '/// class Parcel',
    '/// !startsub invisible', '/// class Label', '/// !endsub', '/// @enduml',
    '@startuml', '!startsub Part', 'class Rejected', '!endsub',
    '!startsub part', 'class Ticket', '@enduml',
  ].join('\n'),
  'open.ink': 'Preamble\n  @startuml(id=live)\nclass Last\n',
  'embedded.ink': [
    '// @startuml', '// class Before', '// @pause', 'ignored host text',
    '  // @append class Added', '// @unpause', '// class After', '// @enduml',
  ].join('\n'),
  'invalid.ink': '// @startuml\n // @append class Refused\n// @enduml',
  'bare.ink': 'class Bare',
  'comments.ink': '@startuml\n  // not decorated\nclass Here\n@enduml',
  'https://example.net/lib.ink': '@startuml(id=old)\nclass Old\n@enduml\n@startuml(id=new)\nclass New\n@enduml',
};
const options = { sourceName: 'main.ink', include: createMemoryIncludeResolver(bundle) };
const compile = (source, extra = {}) => preprocessText(source, { ...options, ...extra });
const pinned = { includeBehavior: 'plantuml-1.2026.8' };

test('module wrapper selection uses zero-based indexes, IDs and full quoted output names', () => {
  for (const selector of ['1', 'dispatch', 'Outdoor route']) {
    const result = compile(`!include 'lib/packer.ink'!${selector}`);
    assert.equal(result.ok, true);
    assert.equal(result.value.source, '      class Locker');
    assert.equal(result.value.lines[0].location.file, 'lib/packer.ink');
    assert.equal(result.value.lines[0].location.line, 6);
  }
  assert.equal(compile('!include lib/packer.ink').value.source, 'class Prior');
  assert.equal(compile('!include lib/packer.ink!missing').ok, false);
});

test('subparts collect matching sections from multiple envelopes and preserve source positions', () => {
  const result = compile('!includesub lib/fragments.ink!part');
  assert.equal(result.ok, true);
  assert.deepEqual(result.value.lines.map(row => row.raw.trim()), ['class Parcel','class Label','class Ticket']);
  assert.deepEqual(result.value.lines.map(row => row.location.line), [3,5,13]);
  assert.equal(compile('!includesub lib/fragments.ink!Part', pinned).value.source, 'class Rejected');
  assert.match(compile('!includesub lib/fragments.ink!PART').diagnostics[0].message, /not found/);
});

test('documented pause and append mask host code and retain the payload column', () => {
  const result = compile('!include embedded.ink');
  assert.equal(result.ok, true);
  assert.deepEqual(result.value.lines.map(row => row.raw.trim()), ['class Before','class Added','class After']);
  const added = result.value.lines[1];
  assert.equal(added.raw.indexOf('class') + 1, 14);
  assert.equal(added.location.line, 5);
  assert.equal(added.columns[13], 14);
  const invalid = compile('!include invalid.ink');
  assert.equal(invalid.ok, false);
  assert.equal(invalid.diagnostics[0].location.file, 'invalid.ink');
  assert.equal(invalid.diagnostics[0].location.column, 5);
});

test('EOF finishes the chosen included envelope and adds a located warning', () => {
  const result = compile('!include open.ink!live');
  assert.equal(result.value.source, 'class Last');
  const warning = result.value.diagnostics[0];
  assert.equal(warning.code, 'text-include-unclosed');
  assert.deepEqual(warning.location, { file: 'open.ink', line: 2, column: 3 });
  assert.deepEqual(warning.expansionTrace, [{ file: 'main.ink',line: 1,column: 1 }]);
});

test('the pinned policy reports local ignored selectors but respects explicit URL selection', () => {
  const result = compile('!include lib/packer.ink!dispatch', pinned);
  assert.equal(result.value.source, 'class Prior');
  assert.equal(result.value.diagnostics[0].code, 'text-include-compatibility');
  assert.equal(compile('!include bare.ink!anything', pinned).value.source, 'class Bare');
  assert.equal(compile('!include bare.ink!anything').ok, false);
  assert.equal(compile('!includeurl https://example.net/lib.ink!new', pinned).value.source, 'class New');
  const comment = compile('!include comments.ink', pinned);
  assert.equal(comment.ok, false);
  assert.equal(comment.diagnostics[0].location.line, 2);
});

test('stable module and literal selector determine duplicate include_once identity', () => {
  const result = compile('!include lib/packer.ink!prior\n!include_once lib/packer.ink!dispatch');
  assert.equal(result.ok, true);
  assert.deepEqual(result.value.lines.map(row => row.raw.trim()), ['class Prior','class Locker']);
  const duplicate = compile('!include lib/packer.ink!dispatch\n!include_once lib/./packer.ink!dispatch');
  assert.equal(duplicate.ok, false);
  assert.match(duplicate.diagnostics[0].message, /already included/);
});
