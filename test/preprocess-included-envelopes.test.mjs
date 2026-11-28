import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createMemoryIncludeResolver, preprocessText, preprocessTextAsync } from '@inkstick/core';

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

test('active source markers preserve ordinary statements and their original row numbers', () => {
  const source = 'class Desk\n  !startsub Available\n  class Locker\n!endsub\nclass Archive';
  const result = preprocessText(source, { sourceName: 'dispatch.ink' });
  assert.equal(result.ok, true);
  assert.equal(result.value.source, 'class Desk\n  class Locker\nclass Archive');
  assert.deepEqual(result.value.lines.map(line => line.location.line), [1, 3, 5]);
  assert.equal(preprocessText('!endsub\nclass Desk\n!startsub final\nclass Archive').value.source, 'class Desk\nclass Archive');
});

test('ordinary wrapped includes keep all subpart content under both policies', async () => {
  const text = '@startuml(id=review)\nclass Desk\n!startsub Audit\nclass Audit\n!endsub\nclass Archive\n@enduml';
  const include = () => ({ id: 'bundle/roles.ink', source: text });
  for (const includeBehavior of ['documented', 'plantuml-1.2026.8']) {
    const result = await preprocessTextAsync('!include roles.ink', { include: async () => include(), includeBehavior });
    assert.equal(result.value.source, 'class Desk\nclass Audit\nclass Archive');
    assert.deepEqual(result.value.lines.map(line => line.location.line), [2, 4, 6]);
  }
});

test('a selected section ends at the next closer and can reappear later', () => {
  const body = 'class Unselected\n!startsub Keep\nclass First\n!startsub Child\nclass BeforeClose\n' +
    '!endsub\nclass AfterClose\n!endsub\n!startsub Keep\nclass Repeated\n!endsub';
  const result = preprocessText('!includesub fragment.ink!Keep', {
    include: () => ({ id: 'fragment.ink', source: body }),
  });
  assert.equal(result.value.source, 'class First\nclass BeforeClose\nclass Repeated');
});

test('invalid ordinary markers retain physical source and include traces', () => {
  for (const marker of ['!startsub', '!startsub more than one']) {
    const result = preprocessText('!include sample.ink', {
      sourceName: 'root.ink', include: () => ({ id: 'lib/sample.ink', source: `class Desk\n  ${marker}\nclass Failed` }),
    });
    const issue = result.diagnostics[0];
    assert.equal(result.ok, false);
    assert.equal(issue.message, 'Missing or malformed argument for !startsub.');
    assert.deepEqual(issue.location, { file: 'lib/sample.ink', line: 2, column: 3 });
    assert.deepEqual(issue.expansionTrace, [{ file: 'root.ink', line: 1, column: 1 }]);
    assert.equal(result.partial.source, 'class Desk');
  }
});

test('ordinary subpart boundaries are case-sensitive and preserve assignment precedence', () => {
  const source = '!startsub = "a"\n!endsub = "b"\n!StartSub Scoped\nA -> B: startsub endsub\n!EndSub\n!endsub suffix';
  const result = preprocessText(source);
  assert.equal(result.value.source, '!StartSub Scoped\nA -> B: a b\n!EndSub\n!b suffix');
});

test('the runnable example distinguishes a subpart from a whole module', () => {
  const example = fileURLToPath(new URL('../examples/preprocess-subparts.mjs', import.meta.url));
  const run = (...args) => execFileSync(process.execPath, [example, ...args], { encoding: 'utf8' });
  assert.equal(run(), 'class Reviewer\n');
  assert.equal(run('all'), 'class Dispatcher\nclass Reviewer\nclass Archive\n');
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
