import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  DiagramError, DocumentSetSchema, isDocumentSetInput, parseDocumentSet, validateDocumentSet,
} from '@inkstick/core';
import { parcelDocumentSet } from '../examples/parcel-document-set.mjs';

const classModel = { type: 'class', nodes: [{ id: 'A', kind: 'class' }] };

test('a typed set preserves document order and independent diagram identities', () => {
  const set = parcelDocumentSet();
  assert.equal(set.version, 1);
  assert.ok(isDocumentSetInput(set));
  assert.deepEqual(set.documents.map(row => [row.id, row.diagram.type, row.outputName]), [
    ['structure', 'class', 'parcel-types'], ['lifecycle', 'state', 'locker-lifecycle'],
  ]);
  assert.ok(set.documents.every(row => row.diagram.nodes.some(node => node.id === 'Locker')));
  assert.deepEqual(parseDocumentSet(JSON.parse(JSON.stringify(set))), set);
});

test('single diagrams promote into one deterministic document', () => {
  assert.equal(isDocumentSetInput(classModel), false);
  const set = parseDocumentSet(classModel);
  assert.equal(set.documents[0].id, 'document-1');
  assert.equal(set.documents[0].diagram.type, 'class');
  assert.deepEqual(DocumentSetSchema.parse(set), set);
});

test('duplicate document IDs and invalid scoped endpoints refuse the whole set', () => {
  const set = parcelDocumentSet();
  set.documents[1].id = 'structure';
  set.documents[1].diagram.edges[0].to = 'Ticket';
  const result = validateDocumentSet(set);
  assert.equal(result.ok, false);
  assert.equal(result.documentSet, undefined);
  assert.ok(result.diagnostics.some(row => row.code === 'duplicate-document-id' && row.path === 'documents.1.id'));
  assert.ok(result.diagnostics.some(row => row.path === 'documents.1.diagram.edges.0.to'));
  assert.throws(() => parseDocumentSet(set), DiagramError);
});

test('source page groups require complete contiguous order and shared source identity', () => {
  const pages = position => ({
    id: 'part-' + position, diagram: classModel, sourceId: 'cover', outputName: 'guide',
    sourcePage: { group: 'chapters', number: position, count: 2 },
  });
  const set = { type: 'document-set', documents: [pages(1), pages(2)] };
  assert.equal(parseDocumentSet(set).documents.length, 2);
  set.documents.splice(1, 0, { id: 'other', diagram: classModel });
  assert.ok(validateDocumentSet(set).diagnostics.some(row => row.code === 'source-page-group' &&
    row.path === 'documents.2.sourcePage'));
  set.documents.splice(1, 1);
  set.documents[1].sourceId = 'other';
  assert.ok(validateDocumentSet(set).diagnostics.some(row => row.code === 'source-page-group'));
});

test('published document schema exposes versioned ordered entries', async () => {
  const schema = JSON.parse(await readFile(new URL('../schema/document-set-v1.json', import.meta.url), 'utf8'));
  assert.equal(schema.$ref, '#/$defs/DocumentSet');
  const { properties } = schema.$defs.DocumentSet;
  assert.equal(properties.type.const, 'document-set');
  assert.equal(properties.version.const, 1);
  assert.equal(properties.documents.maxItems, 1000);
  assert.equal(schema.$defs.DocumentEntry.properties.diagram.$ref, 'diagram-v1.json');
});
