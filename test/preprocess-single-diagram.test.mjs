import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compileText, compileTextAsync, createMemoryIncludeResolver, extractDiagramMetadata, parseDiagramAsync,
  parseText, parseTextAsync, renderSvg, validate, validateAsync } from '@inkstick/core';

const source = '\uFEFF@startuml\r\nclass Desk\r\n!include parts/parcel.ink!receiver\r\nDesk -- Parcel\r\n@enduml\r\n';
const include = createMemoryIncludeResolver({
  'app/parts/parcel.ink': [
    'intro','@startuml(id=wrong)','class Ignore','@enduml',
    '/// @startuml(id=receiver)','/// class Parcel','/// @enduml',
  ].join('\n'),
  'app/bad.ink': '!include nested.ink\n',
  'app/nested.ink': 'class Parcel\nParcel --|> Parcel\n',
  'app/syntax.ink': '  class Parcel {\n',
  'app/early.ink': 'Desk -> Parcel: First\n@enddef\nParcel --> Desk: Hidden',
});
const options = { sourceName: 'app/intake.ink', include };
const hasTrace = location => location.expansionTrace?.[0].file === options.sourceName;

test('compile and parse expand a named source before lowering Class with module coordinates', () => {
  const read = compileText(source, options);
  assert.equal(read.ok, true, JSON.stringify(read.diagnostics));
  assert.deepEqual(read.input.nodes.map(row => row.id), ['Desk','Parcel']);
  assert.deepEqual(parseText(source, options).edges.map(edge => [edge.from,edge.to]), [['Desk','Parcel']]);
  const position = read.sourceMap['nodes.1'];
  assert.equal(position.file, 'app/parts/parcel.ink');
  assert.equal(position.line, 6);
  assert.equal(position.column, 5);
  assert.deepEqual(position.expansionTrace, [{ file: options.sourceName, line: 3, column: 1 }]);
});

test('async resolver and parse entry points preserve identity and canonical output', async () => {
  const settings = { ...options, include: async request => include(request) };
  assert.deepEqual(await compileTextAsync(source, settings), compileText(source, options));
  assert.deepEqual(await parseTextAsync(source, settings), parseText(source, options));
  assert.deepEqual(await parseDiagramAsync(source, settings), parseText(source, options));
  assert.deepEqual(await validateAsync(source, settings), validate(source, options));
});

test('validation and syntax failures identify the nested module in physical source', () => {
  const graph = validate('!include bad.ink', options);
  assert.equal(graph.ok, false);
  const diagnostic = graph.diagnostics.find(row => row.code === 'self-generalization');
  assert.equal(diagnostic.location.file, 'app/nested.ink');
  assert.equal(diagnostic.sourceLine, 'Parcel --|> Parcel');
  assert.equal(diagnostic.expansionTrace.length, 2);
  assert.ok(hasTrace(diagnostic.location));
  const syntax = compileText('!include syntax.ink', options);
  assert.equal(syntax.ok, false);
  assert.equal(syntax.diagnostics[0].location.file, 'app/syntax.ink');
  assert.ok(hasTrace(syntax.diagnostics[0].location));
});

test('ordinary text include without a resolver reports the missing capability', () => {
  const result = compileText('!include unavailable.ink\nclass Desk');
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].code, 'text-unsupported');
  assert.match(result.diagnostics[0].message, /requires an include resolver/);
});

test('metadata reuses exactly one expanded reader result from rendering', async () => {
  let calls = 0;
  const preprocess = { ...options, include: request => { calls++; return include(request); } };
  const image = await renderSvg(source, { preprocess, metadata: true });
  const metadata = extractDiagramMetadata(image);
  assert.equal(calls, 1);
  assert.equal(metadata.source, source);
  assert.doesNotMatch(metadata.expandedSource, /!include/);
  assert.match(metadata.expandedSource, / {4}class Parcel/);
  assert.deepEqual(metadata.model, parseText(source, options));
  await assert.rejects(renderSvg(source, { preprocess: { ...options, include: async request => include(request) } }),
    /This resource resolver is asynchronous/);
});

test('pinned early ending changes reader input and retains its full preprocess receipt', () => {
  const raw = '!include early.ink\nDesk -> Parcel: Later';
  const result = compileText(raw, { ...options, includeBehavior: 'plantuml-1.2026.8' });
  assert.equal(result.ok, true);
  assert.deepEqual(result.input.events.map(event => event.label), ['First']);
  assert.match(result.preprocessed.source, /Later/);
});
