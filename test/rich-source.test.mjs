import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import {
  compileText, createMemoryIncludeResolver, parseDocumentSet, parseText, render, validate, validateDocumentSet,
} from '@inkstick/core';

test('detects inline formatting without altering the canonical label or message ends', async () => {
  const input = await readFile(new URL('../examples/rich-sequence.ink', import.meta.url), 'utf8');
  const compiled = compileText(input);
  assert.equal(compiled.ok, true);
  assert.equal(compiled.input.textFormat, 'creole');
  const model = parseText(input);
  assert.equal(model.participants[0].label, 'Loader <U+221E>');
  assert.deepEqual([model.events[0].from, model.events[0].to, model.events[0].label], ['Loader', 'Desk', '**Ready** at bay']);
  const { svg } = await render(input);
  assert.match(svg, /data-rich-run="true"[^>]*>Ready</);
  assert.match(svg, /<a href="https:\/\/example.org\/dispatch"/);
});

test('plain compact labels keep unknown tags, partial markers and URL punctuation literally', () => {
  const input = 'class "Parcel<Fuel> **ready" as Depot\nDepot --> Locker: https://example.org/plan';
  const diagram = parseText(input);
  assert.equal(diagram.textFormat,'plain');
  assert.equal(diagram.nodes[0].label,'Parcel<Fuel> **ready');
  assert.equal(diagram.edges[0].label,'https://example.org/plan');
});

test('malformed inline fonts are syntax diagnostics with display and physical positions', () => {
  const source = 'A -> B: Open <font color>Broken';
  const compilation = compileText(source);
  assert.equal(compilation.ok, true);
  assert.equal(compilation.input.textFormat, 'creole');
  const result = validate(source);
  assert.equal(result.ok, false);
  assert.deepEqual(result.diagnostics[0], {
    severity: 'error', code: 'text-syntax', path: 'events.0.label', message: 'Malformed font attributes.',
    hint: 'Use <font color="blue" size="22">text</font>.',
    textLocation: { line: 1, column: 6 }, location: { line: 1, column: 14 },
    sourceLine: source, endLocation: { line: 1, column: 19 },
  });
});

test('unsupported targets and sizes preserve direct title and quoted node locations', () => {
  for (const source of ['title Check [[javascript:blocked Ignore]]\nclass Depot',
    'class "<size:2147483648>Depot" as D', 'participant "Check <size:2147483648>D" as A\nA -> B']) {
    const result = validate(source);
    assert.equal(result.ok, false);
    const [row] = result.diagnostics;
    assert.equal(row.code, 'text-unsupported');
    const token = source.includes('[[') ? '[[' : '<';
    assert.equal(row.location.column, source.indexOf(token) + 1);
  }
});

test('canonical Creole failures report the model path and display position', () => {
  const input = { type: 'class', nodes: [{ id: 'Depot', kind: 'class', label: 'Line\nTrace <font color>Open' }] };
  assert.equal(validate(input).ok, true);
  const refused = validate({ ...input, textFormat: 'creole' });
  assert.equal(refused.ok, false);
  assert.equal(refused.diagnostics[0].code, 'rich-text-syntax');
  assert.equal(refused.diagnostics[0].path, 'nodes.0.label');
  assert.deepEqual(refused.diagnostics[0].textLocation, { line: 2, column: 7 });
  assert.equal(refused.diagnostics[0].location, undefined);
});

test('one malformed named envelope retains its own path and physical origin', () => {
  const source = '@startuml(id=valid)\nclass Parcel\n@enduml\n@startuml(id=second)\nclass "Check <font color>Bad" as Record\n@enduml';
  const refused = validateDocumentSet(source, { sourceName: 'audit.puml' });
  const [row] = refused.diagnostics;
  assert.equal(refused.ok, false);
  assert.equal(row.path, 'documents.1.diagram.nodes.0.label');
  assert.deepEqual(row.location, { file: 'audit.puml', line: 5, column: 14 });
});

test('independent envelopes infer their own display modes', () => {
  const input = '@startuml(id=one)\nclass "**Depot**" as Depot\n@enduml\n@startuml(id=two)\nclass Plain\n@enduml';
  const docs = parseDocumentSet(input);
  assert.deepEqual(docs.documents.map(row => row.diagram.textFormat), ['creole', 'plain']);
});

test('supplied module grammar errors point into the module with expansion trace', () => {
  const input = '!include depots.ink\nclass Depot';
  const result = validate(input, {
    sourceName: 'audit.puml',
    include: createMemoryIncludeResolver({ 'depots.ink': 'title Verify <font color>Bad' }),
  });
  assert.equal(result.ok, false);
  const [row] = result.diagnostics;
  assert.equal(row.code, 'text-syntax');
  assert.equal(row.location.file, 'depots.ink');
  assert.deepEqual([row.location.line, row.location.column], [1, 14]);
  assert.equal(row.expansionTrace[0].file, 'audit.puml');
});
