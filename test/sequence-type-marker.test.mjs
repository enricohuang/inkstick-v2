import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { compileDocumentSet, compileText, extractDiagramMetadata, render, rendererNames, renderPageFromResult } from '@inkstick/core';

const file = 'type.ink';
const compile = source => compileText(source, { sourceName: file });
const origin = (line, column = 1) => ({ file, line, column });
const example = await readFile(new URL('../examples/sequence-type-marker.ink', import.meta.url), 'utf8');
function sequence(result) {
  assert.ok(result.ok, JSON.stringify(result.diagnostics));
  assert.equal(result.input.type, 'sequence');
  return result.input;
}

test('an explicit Sequence type marker records its source origin', () => {
  const result = compile('sequence\nDesk -> Review: Confirm');
  assert.equal(sequence(result).events[0].label, 'Confirm');
  assert.deepEqual(result.sourceMap.type, origin(1));
  assert.deepEqual(result.sourceMap.events, origin(2));
});

test('the optional marker can follow an interaction row', () => {
  const result = compile('Desk -> Review: Confirm\n  sequence\nReview --> Desk: Received');
  assert.equal(sequence(result).events.length, 2);
  assert.deepEqual(result.sourceMap.type, origin(2, 3));
  assert.deepEqual(result.sourceMap.events, origin(3));
  assert.deepEqual(result.sourceMap['events.0.from'], origin(1));
});

test('a type marker and event collection retain their physical positions under CRLF', () => {
  const result = compile('\uFEFF  sequence\r\nDesk -> Review\r\n');
  assert.equal(sequence(result).events.length, 1);
  assert.deepEqual(result.sourceMap.type, origin(1, 3));
  assert.deepEqual(result.sourceMap.events, origin(3));
});

test('a wrapped diagram can place its marker after a title', () => {
  const result = compile('@startuml\ntitle Loading desk\n  sequence\nDesk -> Review: Confirm\n@enduml');
  assert.equal(sequence(result).title, 'Loading desk');
  assert.deepEqual(result.sourceMap.type, origin(3, 3));
});

test('a distinct lowercase word is required for the marker', () => {
  const result = compile('SEQUENCE\nDesk -> Review: Confirm');
  assert.equal(result.ok, false);
  assert.equal(result.sourceMap?.type, undefined);
});

test('sequence can still be the sender of a message', () => {
  const result = compile('sequence -> Review: Confirm');
  assert.equal(sequence(result).events[0].from, 'sequence');
  assert.equal(result.sourceMap.type, undefined);
});

test('a linked message can use the same sender name', () => {
  const result = compile('sequence -> Review [[https://example.org/confirm]]: Confirm');
  const { events } = sequence(result);
  assert.equal(events[0].from, 'sequence');
  assert.deepEqual(events[0].link, { href: 'https://example.org/confirm' });
  assert.equal(result.sourceMap.type, undefined);
});

test('a literal Sequence note can contain the same word', () => {
  const result = compile('note across\nsequence\nend note\nsequence\nDesk -> Review: Confirm');
  assert.equal(sequence(result).events[0].label, 'sequence');
  assert.deepEqual(result.sourceMap.type, origin(4));
});

test('an envelope containing only the marker describes an intentional empty view', () => {
  const result = compile('@startuml\n  sequence\n@enduml');
  assert.equal(sequence(result).emptyView, true);
  assert.deepEqual(result.sourceMap.emptyView, origin(1));
});

test('a retained blank body row produces a located empty-view issue and partial map', () => {
  const result = compile('@startuml\nsequence\n\n@enduml');
  assert.equal(result.ok, false);
  assert.equal(result.diagnostics[0].message, 'An empty UML envelope contains retained blank body rows.');
  assert.deepEqual(result.diagnostics[0].location, origin(2));
  assert.deepEqual(result.sourceMap.type, origin(2));
});

test('a repeated marker reports the original declaration location', () => {
  const result = compile('  sequence\n\n sequence\nDesk -> Review');
  assert.equal(result.ok, false);
  const diagnostic = result.diagnostics[0];
  assert.equal(diagnostic.message, 'Duplicate type declaration.');
  assert.equal(diagnostic.hint, 'Keep one declaration; the first is at 1:3.');
  assert.deepEqual(diagnostic.location, origin(3, 2));
  assert.deepEqual(result.sourceMap.type, origin(1, 3));
});

test('a qualified marker locates the extra token and preserves the type origin', () => {
  const result = compile('sequence  2.5.1');
  assert.equal(result.ok, false);
  const diagnostic = result.diagnostics[0];
  assert.equal(diagnostic.message, 'Use sequence on its own; declare the language with uml 2.5.1.');
  assert.deepEqual(diagnostic.location, origin(1, 11));
  assert.deepEqual(result.sourceMap.type, origin(1));
});

test('a type origin survives preprocessing when a variable supplies an endpoint', () => {
  const result = compile('!define ID Desk\nsequence\nID -> Review: Confirm');
  assert.equal(sequence(result).events[0].from, 'Desk');
  assert.deepEqual(result.sourceMap.type, origin(2));
});

test('wrapped failures retain the type position in the physical source', () => {
  const result = compile('Cover text\n@startuml\n  sequence\nsequence\n@enduml');
  assert.equal(result.ok, false);
  assert.deepEqual(result.sourceMap.type, origin(3, 3));
  assert.deepEqual(result.diagnostics[0].location, origin(4));
});

test('a failed named document retains the known type and its physical location', () => {
  const result = compileDocumentSet('@startuml(id=first) ledger\nclass Ledger\n@enduml\n' +
    '@startuml(id=second) review\n  sequence\nsequence\n@enduml', { sourceName: file });
  assert.equal(result.ok, false);
  assert.deepEqual(result.sourceMap['documents.1.diagram.type'], origin(5, 3));
  assert.equal(result.diagnostics[0].path, 'documents.1.diagram');
});

test('the type marker and UML edition declaration resolve independently', () => {
  const result = compile('sequence\numl 2.5.1\nDesk -> Review: Confirm');
  assert.equal(sequence(result).umlVersion, '2.5.1');
  assert.deepEqual(result.sourceMap.type, origin(1));
  assert.deepEqual(result.sourceMap.umlVersion, origin(2, 5));
});

for (const renderer of rendererNames) {
  test(`${renderer} renders a typed compact Sequence view on its selected second page`, async () => {
    const result = await render(example, { renderer, metadata: true });
    const { svg } = renderPageFromResult(result, 2);
    const visible = svg.replace(/<metadata[^>]*>[\s\S]*?<\/metadata>/g, '');
    assert.ok(visible.includes('Stock card confirmed'));
    assert.ok(!visible.includes('Verify the stock card'));
    assert.equal(extractDiagramMetadata(result.svg).model.type, 'sequence');
  });
}
