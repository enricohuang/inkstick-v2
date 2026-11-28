import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  exportScxml, exportScxmlDocuments, iterateDocumentExports, iterateScxmlDocuments,
  planDocumentExports, renderDocuments,
} from '@inkstick/core';
import { parcelDocumentSet } from '../examples/parcel-document-set.mjs';

const names = plan => [...plan.descriptors()].map(row => row.artifact.fileName);

test('the planner selects a canonical document by ordinal, ID and scoped source ID', () => {
  const set = parcelDocumentSet();
  set.documents[0].sourceId = 'source-types';
  set.documents[1].sourceId = 'source-events';
  const chosen = planDocumentExports(set, { document: 'source-events', format: 'png' });
  const [row] = chosen.descriptors();
  assert.deepEqual(row.sourceDocument, {
    id: 'lifecycle', number: 2, count: 2, sourceId: 'source-events', outputName: 'locker-lifecycle',
  });
  assert.equal(row.artifact.fileName, 'locker-lifecycle.png');
  assert.equal(row.artifact.count, 1);
  assert.equal(row.page, 1);
  assert.deepEqual(names(planDocumentExports(set, { document: 2 })), ['locker-lifecycle.svg']);
  assert.deepEqual(names(planDocumentExports(set, { document: 'lifecycle' })), ['locker-lifecycle.svg']);
  assert.throws(() => planDocumentExports(set, { document: 3 }), /from 1 through 2/);
});

test('output format, numbering, collisions and positioned selection stay deterministic', () => {
  const set = parcelDocumentSet();
  set.documents[1].outputName = 'parcel-types.png';
  assert.deepEqual(names(planDocumentExports(set)), ['parcel-types.svg', 'parcel-types_001.svg']);
  assert.deepEqual(names(planDocumentExports(set, { format: 'png', page: 2 })), ['parcel-types_001.png']);
  assert.deepEqual(names(planDocumentExports(set, { collisions: 'overwrite' })), ['parcel-types.svg', 'parcel-types.svg']);
  assert.throws(() => planDocumentExports(set, { collisions: 'error' }).preflight(), /requested more than once/);
  assert.deepEqual(names(planDocumentExports(set, { baseName: 'demo', overrideNames: true })), ['demo.svg', 'demo_001.svg']);
});

test('named logical source pages retain their suffix and source identity when selected', () => {
  const diagram = parcelDocumentSet().documents[1].diagram;
  const set = { type: 'document-set', documents: [1, 2].map(number => ({
    id: 'page-' + number, outputName: 'events', sourceId: 'flow',
    sourcePage: { group: 'logical', number, count: 2 }, diagram,
  })) };
  const plan = planDocumentExports(set, { document: 'flow', format: 'scxml' });
  assert.deepEqual(names(plan), ['events.scxml', 'events_001.scxml']);
  assert.deepEqual(names(planDocumentExports(set, { document: 'page-2', format: 'scxml' })), ['events_001.scxml']);
  assert.throws(() => planDocumentExports(set, { pages: 'all', format: 'scxml' }), /visual pages cannot split identity/);
});

test('both rendering styles stream only the selected diagrams and honor the accumulation bound', async () => {
  const set = parcelDocumentSet();
  for (const renderer of ['inkstick', 'excalidraw']) {
    const results = await renderDocuments(set, { renderer, document: 'structure' });
    assert.equal(results.length, 1);
    assert.equal(results[0].renderer, renderer);
    assert.equal(results[0].artifact.fileName, 'parcel-types.svg');
    assert.match(results[0].svg, /Parcel locker/);
  }
  const streamed = [];
  for await (const row of iterateDocumentExports(set, { page: 2 })) streamed.push(row.artifact.fileName);
  assert.deepEqual(streamed, ['locker-lifecycle.svg']);
  await assert.rejects(renderDocuments(set, { maxExports: 1 }), /above maxExports 1/);
});

test('SCXML shares artifact selection and rejects mixed-family batches before returning an array', async () => {
  const set = parcelDocumentSet();
  const chosen = await exportScxmlDocuments(set, { document: 'lifecycle', profile: 'statechart' });
  assert.equal(chosen.length, 1);
  assert.equal(chosen[0].artifact.fileName, 'locker-lifecycle.scxml');
  assert.equal(chosen[0].xml, exportScxml(set.documents[1].diagram, { profile: 'statechart' }).xml);
  await assert.rejects(exportScxmlDocuments(set), /SCXML exports require a state diagram/);

  const source = await readFile(new URL('../examples/parcel-document-set.puml', import.meta.url), 'utf8');
  const streamed = [];
  for await (const row of iterateScxmlDocuments(source, { document: 'events' })) streamed.push(row.artifact.fileName);
  assert.deepEqual(streamed, ['locker-flow.scxml']);
});
