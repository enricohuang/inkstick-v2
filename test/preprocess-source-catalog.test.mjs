import assert from 'node:assert/strict';
import test from 'node:test';
import { compileDocumentSet, compileDocumentSetAsync, compileText, compileTextAsync, createMemorySourceCatalog, preprocessText } from '@inkstick/core';

const catalog = createMemorySourceCatalog({ standardLibraries: {
  review: { modules: {
    'dispatch/root.puml': '!include receipt.iuml\n!include supplied.iuml',
    'dispatch/receipt.iuml': { id: 'catalog/review/receipt.iuml', source: 'class Receipt' },
    'packet.iuml': '@startuml(id=first)\nclass One\n@enduml\n@startuml(id=second)\nclass Two\n@enduml',
    'data.json': '{"caption":"Dispatch review"}',
  } },
} });

test('catalog resources precede the explicit loader and missing siblings reach it', async () => {
  const input = '!include <REVIEW/dispatch/root>\nclass Host\nHost --> Receipt';
  const seen = [];
  const include = request => {
    seen.push([request.target, request.from]);
    return { id: 'supplied.iuml', source: 'class Supplied' };
  };
  const options = {catalog, include};
  for (const result of [compileText(input, options), await compileTextAsync(input, { ...options, include: async request => include(request) })]) {
    assert.equal(result.ok, true);
    assert.deepEqual(result.input.nodes.map(node => node.id), ['Receipt', 'Supplied', 'Host']);
    assert.equal(result.sourceMap['nodes.0'].file, 'catalog/review/receipt.iuml');
    assert.equal(result.sourceMap['nodes.1'].file, 'supplied.iuml');
  }
  assert.deepEqual(seen, [
    ['supplied.iuml', 'stdlib:///review/dispatch/root.puml'], ['supplied.iuml', 'stdlib:///review/dispatch/root.puml'],
  ]);
});

test('catalog packet selectors and scoped document compilation keep physical origins', async () => {
  const source = '@startuml(id=review)\n!include <review/packet.iuml>!second\nclass Host\n@enduml';
  for (const result of [compileDocumentSet(source, { catalog }), await compileDocumentSetAsync(source, { catalog })]) {
    assert.equal(result.ok, true);
    assert.equal(result.input.documents[0].diagram.nodes[0].id, 'Two');
    const at = result.sourceMap['documents.0.diagram.nodes.0'];
    assert.equal(at.file, 'stdlib:///review/packet.iuml');
    assert.equal(at.line, 5);
  }
});

test('catalog text can supply JSON data through the common resource reader', () => {
  const source = '!$labels = %load_json("<review/data.json>")\ntitle $labels.caption\nclass Host';
  const result = compileText(source, { catalog });
  assert.equal(result.ok, true);
  assert.equal(result.input.title, 'Dispatch review');
});

test('malformed catalog lookups keep the directive and an actionable error', () => {
  const missing = preprocessText('!include <review/missing>', { catalog, sourceName: 'desk.ink' });
  assert.equal(missing.ok, false);
  assert.match(missing.diagnostics[0].message, /was not found/);
  assert.deepEqual(missing.diagnostics[0].location, { file: 'desk.ink', line: 1, column: 1 });
  const malformed = preprocessText('!include <review>', { catalog });
  assert.equal(malformed.diagnostics[0].code, 'text-syntax');
  assert.match(malformed.diagnostics[0].message, /<library\/member>/);
  assert.match(malformed.diagnostics[0].hint, /bounded source catalog/);
});
