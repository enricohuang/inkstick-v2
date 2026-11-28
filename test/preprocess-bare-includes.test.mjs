import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createMemoryIncludeResolver, preprocessText, preprocessTextAsync } from '@inkstick/core';

const modules = {
  'app/parts/parcel.ink': '\uFEFFclass Parcel\r\n!include audit.ink\n',
  'app/parts/audit.ink': "' design note\n  class Audit\n",
  'local file.ink': 'class Local',
  'cycle.ink': '!include cycle.ink',
  'https://example.org/modules/core.ink': 'class FromMemory',
};
const include = createMemoryIncludeResolver(modules);
const sourceName = 'app/main.ink';
const shared = { sourceName, include };

test('preprocessing normalizes source and retains source spans through continuations', () => {
  const original = "\uFEFF' note\r\nclass Long\\\r\n    Name\r\n// preserved\r\n";
  const result = preprocessText(original, shared);
  assert.equal(result.ok, true);
  assert.equal(result.value.source,'class Long    Name\n// preserved\n');
  const first = result.value.lines[0];
  assert.deepEqual(first.origins.map(span => [span.offset, span.length, span.location.line]), [[0,10,2],[10,8,3]]);
  assert.deepEqual(first.columns.slice(9,13), [10,1,2,3]);
  assert.equal(result.value.sources[sourceName], original);
});

test('nested includes resolve relative to the module and preserve each caller location', () => {
  const result = preprocessText('class Desk\n  !include parts/parcel.ink\nDesk -- Parcel\n', shared);
  assert.equal(result.ok, true);
  assert.equal(result.value.source, 'class Desk\nclass Parcel\n  class Audit\nDesk -- Parcel\n');
  const audit = result.value.lines[2];
  assert.equal(audit.location.file, 'app/parts/audit.ink');
  assert.equal(audit.location.line, 2);
  assert.deepEqual(audit.trace, [
    { file: sourceName,line: 2,column: 3 },
    { file: 'app/parts/parcel.ink',line: 2,column: 1 },
  ]);
  assert.deepEqual(audit.origins[0].location.expansionTrace, audit.trace);
});

test('repeat behavior uses module identity, with a warning under the pinned policy', () => {
  const repeated = preprocessText('!include "local file.ink"\n!include_many "local file.ink"', shared);
  assert.equal(repeated.value.source, 'class Local\nclass Local');
  const twice = '!include parts/audit.ink\n!include_once parts/./audit.ink';
  const documented = preprocessText(twice, shared);
  assert.equal(documented.ok, false);
  assert.equal(documented.diagnostics[0].location.line, 2);
  assert.match(documented.diagnostics[0].message, /already included/);
  const captured = preprocessText(twice, { ...shared, includeBehavior:'plantuml-1.2026.8' });
  assert.equal(captured.ok, true);
  assert.equal(captured.value.source, '  class Audit\n  class Audit');
  assert.equal(captured.value.diagnostics[0].code, 'text-include-compatibility');
});

test('the memory resolver snapshots data and joins URL paths without fetching', () => {
  const bundle = { ...modules };
  const resolve = createMemoryIncludeResolver(bundle);
  bundle['https://example.org/modules/core.ink'] = 'changed';
  const result = preprocessText('!includeurl ../modules/core.ink#text', {
    include: resolve, sourceName: 'https://example.org/diagrams/parse.ink',
  });
  assert.equal(result.value.source, 'class FromMemory');
  assert.throws(() => createMemoryIncludeResolver({ 'home/item.ink':'first', 'home/./item.ink':'second' }), /Duplicate normalized/);
});

test('explicit async and sync resolvers produce identical expansion and source traces', async () => {
  const input = '!include parts/parcel.ink';
  const resolver = async request => include(request);
  const asynchronous = await preprocessTextAsync(input, { ...shared, include: resolver });
  assert.deepEqual(asynchronous, preprocessText(input, shared));
  const synchronous = preprocessText(input, { ...shared, include: resolver });
  assert.equal(synchronous.ok, false);
  assert.match(synchronous.diagnostics[0].hint, /preprocessTextAsync/);
});

test('missing, malformed and unavailable includes retain physical context and partial output', () => {
  for (const [input, options, code, message] of [
    ['  !include absent.ink', shared, 'text-syntax', /not found/],
    ['  !include missing.ink', { sourceName }, 'text-unsupported', /requires an include resolver/],
    ['  !include  ', shared, 'text-syntax', /Missing or malformed/],
  ]) {
    const result = preprocessText('class Desk\n' + input, options);
    assert.equal(result.ok, false);
    assert.equal(result.diagnostics[0].code, code);
    assert.match(result.diagnostics[0].message, message);
    assert.equal(result.diagnostics[0].sourceLine, input);
    assert.deepEqual(result.diagnostics[0].location, { line:2,column:3,file:sourceName });
    assert.equal(result.partial.source, 'class Desk');
  }
});

test('recursion and output limits fail before another line reaches the expansion', () => {
  const loop = preprocessText('!include cycle.ink', { ...shared, limits: { callDepth: 2 } });
  assert.equal(loop.ok, false);
  assert.equal(loop.diagnostics[0].expansionTrace.length, 2);
  assert.match(loop.diagnostics[0].message, /possible include cycle/);
  const output = preprocessText('class Desk\nclass Locker', { ...shared, limits: { outputCharacters: 12 } });
  assert.equal(output.ok, false);
  assert.equal(output.partial.source, 'class Desk');
  assert.match(output.diagnostics[0].message, /source exceeds its character budget/);
});
