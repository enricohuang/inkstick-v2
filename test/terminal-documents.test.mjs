import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  iterateTextDocumentExports, parseDocumentSet, planDocumentExports, renderText, renderTextDocuments, renderTextPage,
} from '@inkstick/core';

const collection = [
  '@startuml(id=ledger) parcel-stock', 'page 2x2', 'class Parcel', 'class Slot', 'Parcel --> Slot', '@enduml',
  '@startuml(id=handoff) parcel-handoff', 'A -> B: Load parcel', 'newpage Confirm pickup',
  'B --> A: Hold parcel', '@enduml',
].join('\n');

test('terminal collections choose whole structural and selected Sequence pages by default', async () => {
  const results = await renderTextDocuments(collection);
  assert.deepEqual(results.map(({ artifact }) => artifact.fileName), [
    'parcel-stock.utxt', 'parcel-handoff.utxt', 'parcel-handoff_001.utxt',
  ]);
  assert.deepEqual(results.map(({ sourceDocument }) => sourceDocument.sourceId), ['ledger', 'handoff', 'handoff']);
  assert.equal(results[0].page, undefined);
  assert.match(results[0].text, /Parcel/);
  assert.match(results[1].text, /Load parcel/);
  assert.doesNotMatch(results[1].text, /Hold parcel/);
  assert.match(results[2].text, /Hold parcel/);
});

test('named document selection and physical page share the SDK model and terminal bytes', async () => {
  const options = { format: 'atxt', document: 'ledger', page: 3 };
  const [artifact] = await renderTextDocuments(collection, options);
  const stock = parseDocumentSet(collection).documents[0];
  assert.equal(artifact.sourceDocument.id, stock.id);
  assert.equal(artifact.artifact.fileName, 'parcel-stock_002.atxt');
  assert.equal(artifact.page.column, 1);
  assert.equal(artifact.text, (await renderTextPage(stock.diagram, 3, options)).text);
});

test('streamed collections match the bounded array and use the canonical naming plan', async () => {
  const options = { format: 'atxt', pages: 'all' };
  const results = [];
  for await (const result of iterateTextDocumentExports(collection, options)) results.push(result);
  assert.deepEqual(results, await renderTextDocuments(collection, options));
  assert.deepEqual(results.map(({ artifact }) => artifact),
    [...planDocumentExports(collection, options).descriptors()].map(({ artifact }) => artifact));
  assert.equal(results.length, 6);
});

test('whole output keeps both messages and omits selected-page metadata', async () => {
  const [result] = await renderTextDocuments(collection, { document: 2, pages: 'whole' });
  const input = parseDocumentSet(collection).documents[1];
  assert.equal(result.text, (await renderText(input.diagram)).text);
  assert.equal(result.page, undefined);
  assert.match(result.text, /Load parcel[\s\S]*Hold parcel/);
});

test('structural newpage keeps a shared source group and stable artifact suffixes', async () => {
  const input = '@startuml(id=sheet) parcel-sheet\nclass Parcel\nnewpage\nclass Delivery\n@enduml';
  const results = await renderTextDocuments(input, { document: 'sheet', format: 'atxt' });
  assert.deepEqual(results.map(({ artifact }) => artifact.fileName), ['parcel-sheet.atxt','parcel-sheet_001.atxt']);
  assert.deepEqual(results.map(({ sourceDocument }) => sourceDocument.sourceId), ['sheet','sheet']);
  assert.match(results[0].text, /Parcel/);
  assert.match(results[1].text, /Delivery/);
});

test('collision preflight and collection work caps run before emitting a result', async () => {
  const duplicated = '@startuml inventory\nclass Parcel\n@enduml\n@startuml inventory\nclass Delivery\n@enduml';
  await assert.rejects(iterateTextDocumentExports(duplicated, { collisions: 'error' }).next(), /requested more than once/);
  await assert.rejects(renderTextDocuments(collection, { maxExports: 2 }), /3 outputs, above maxExports 2/);
  await assert.rejects(renderTextDocuments(collection, { maxExports: 0 }), /positive safe integer/);
  const [last] = await renderTextDocuments(collection, { page: 3, maxExports: 1 });
  assert.equal(last.artifact.count, 6);
  assert.equal(last.artifact.number, 3);
});
