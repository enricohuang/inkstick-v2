import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  compileDocumentSet, compileDocumentSetAsync, createMemoryIncludeResolver, extractDiagramMetadata, parseDocumentSet,
  parseDocumentSetAsync, renderDocuments, validateDocumentSet, validateDocumentSetAsync,
} from '@inkstick/core';

const names = [
  '@startuml(id=intake) intake', '!include_once shared.ink', 'class Ticket', 'Locker -- Ticket', '@enduml',
  '@startuml(id=review) review', '!include_once shared.ink', 'class Review', 'Locker -- Review', '@enduml',
].join('\n');
const sourceName = 'bundle/main.ink';
const include = createMemoryIncludeResolver({
  'bundle/shared.ink': '\uFEFFclass Locker\r\n',
  'bundle/pages.ink': 'class First\nnewpage\nclass Second',
  'bundle/invalid.ink': 'class Parcel\n  Parcel --|> Parcel',
  'bundle/unclosed.ink': ' @startuml(id=open)\nclass Node',
});
const options = { include, sourceName };

test('same include_once module compiles independently in each source envelope', () => {
  const result = compileDocumentSet(names, options);
  assert.equal(result.ok, true);
  assert.deepEqual(result.input.documents.map(row => row.diagram.nodes.map(node => node.id)), [
    ['Locker','Ticket'], ['Locker','Review'],
  ]);
  assert.equal(result.preprocessed.length, 2);
  for (const [index, line] of [2,7].entries()) {
    const physical = result.sourceMap[`documents.${index}.diagram.nodes.0`];
    assert.equal(physical.file, 'bundle/shared.ink');
    assert.deepEqual(physical.expansionTrace, [{ file: sourceName, line, column: 1 }]);
  }
  assert.equal(result.sources['bundle/shared.ink'], '\uFEFFclass Locker\r\n');
});

test('one imported structural source generates independent selected pages before planning', async () => {
  const source = '@startuml(id=pages) handoff\n!include pages.ink\n@enduml';
  const parsed = parseDocumentSet(source, options);
  assert.deepEqual(parsed.documents.map(row => [row.sourcePage.number, row.diagram.nodes[0].id]), [[1,'First'],[2,'Second']]);
  const [selected] = await renderDocuments(source, { preprocess: options, format: 'svg', page: 2, metadata: true });
  assert.equal(selected.artifact.fileName, 'handoff_001.svg');
  const metadata = extractDiagramMetadata(selected.svg);
  assert.deepEqual(metadata.document, selected.sourceDocument);
  assert.equal(metadata.source, source);
  assert.match(metadata.expandedSource, /class Second/);
  assert.doesNotMatch(metadata.expandedSource, /class First/);
});

test('async collection compilation awaits each resolver in envelope order', async () => {
  const order = [];
  const asyncOptions = { ...options, include: async request => { order.push(request.location.line); return include(request); } };
  assert.deepEqual(await compileDocumentSetAsync(names, asyncOptions), compileDocumentSet(names, options));
  assert.deepEqual(order, [2, 7]);
  assert.deepEqual(await validateDocumentSetAsync(names, asyncOptions), validateDocumentSet(names, options));
  assert.deepEqual(await parseDocumentSetAsync(names, asyncOptions), parseDocumentSet(names, options));
});

test('a selected module contributes scoped model text and does not cause recompilation', async () => {
  let calls = 0;
  const [view] = await renderDocuments(names, { document: 'review', metadata: true,
    preprocess: { ...options, include: request => { calls++; return include(request); } } });
  assert.equal(calls, 2);
  const record = extractDiagramMetadata(view.svg);
  assert.equal(record.document.sourceId, 'review');
  assert.equal(record.source, names);
  assert.match(record.expandedSource, /class Review/);
  assert.doesNotMatch(record.expandedSource, /class Ticket/);
  assert.ok(!JSON.stringify(record.model).includes('bundle/main.ink'));
});

test('included module validation uses its original source line and reports its owning document', () => {
  const packet = '@startuml\n!include invalid.ink\n@enduml\n@startuml\nclass Ready\n@enduml';
  const result = validateDocumentSet(packet, options);
  const row = result.diagnostics.find(row => row.code === 'self-generalization');
  assert.equal(result.ok, false);
  assert.equal(row.path, 'documents.0.diagram.edges.0');
  assert.equal(row.location.file, 'bundle/invalid.ink');
  assert.equal(row.sourceLine, '  Parcel --|> Parcel');
  assert.deepEqual(row.expansionTrace, [{ file: sourceName, line: 2, column: 1 }]);
});

test('partial envelope warnings keep the imported file and precede validated results', () => {
  const packet = '@startuml\n!include unclosed.ink!open\n@enduml\n@startuml\nclass Ready\n@enduml';
  const result = validateDocumentSet(packet, options);
  assert.equal(result.ok, true);
  assert.equal(result.diagnostics[0].code, 'text-include-unclosed');
  assert.equal(result.diagnostics[0].location.file, 'bundle/unclosed.ink');
  assert.equal(result.diagnostics[0].path, 'documents.0.diagram');
});
