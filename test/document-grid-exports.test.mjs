import assert from 'node:assert/strict';
import test from 'node:test';
import { readFile } from 'node:fs/promises';
import {
  compileText, diagram, documentSet, exportXmiDocuments, parseDocumentSet,
  planDocumentExports, renderDocuments, renderPage, validate,
} from '@inkstick/core';
import { dispatchGrid } from '../examples/page-grid.mjs';

const source = await readFile(new URL('../examples/grid-pages.ink', import.meta.url), 'utf8');
const descriptors = (input, options) => Array.from(planDocumentExports(input, options).descriptors());
const names = (input, options) => descriptors(input, options).map(row => row.artifact.fileName);
const pane = label => diagram('class').class('Record', label);

test('compact structural grids and global paints lower with exact source provenance', () => {
  const compiled = compileText('page 2X3\nskinparam pageMargin 6\nskinparam pageExternalColor Gray\nskinparam pageBorderColor #246\nclass Record');
  assert.ok(compiled.ok);
  assert.deepEqual(compiled.input.exportOptions.pages, {
    columns: 2, rows: 3, margin: 6, externalColor: 'gray', borderColor: '#224466',
  });
  assert.deepEqual(compiled.sourceMap['exportOptions.pages.rows'], { line: 1, column: 8 });
  const reset = validate('page 2x2\nskinparam pageBorderColor unknown\nclass Record');
  assert.equal(reset.ok, true);
  assert.equal(reset.diagram.exportOptions.pages.borderColor, 'white');
  assert.equal(reset.diagnostics[0].path, 'exportOptions.pages.borderColor');
});

test('Sequence compact ignores physical grid commands and keeps a lifeline named page', () => {
  const result = validate('page 3x2\nskinparam pageMargin 8\npage -> Queue: reserve');
  assert.equal(result.ok, true);
  assert.equal(result.diagram.exportOptions, undefined);
  assert.equal(result.diagram.events[0].from, 'page');
  assert.deepEqual(result.diagnostics.map(item => item.code), ['text-style-noop','text-style-noop']);
  const malformed = validate('page 0x1\nclass Ticket');
  assert.equal(malformed.ok, false);
  assert.deepEqual(malformed.diagnostics[0].location, { line: 1, column: 6 });
});

test('structural source groups assign contiguous names across tiled and whole constituents', () => {
  const collection = parseDocumentSet(source);
  assert.equal(collection.documents[0].diagram.exportOptions.pages.columns, 2);
  assert.equal(collection.documents[1].diagram.exportOptions, undefined);
  assert.deepEqual(names(collection, { format: 'png' }), [
    'dispatch-review.png', 'dispatch-review_001.png', 'dispatch-review_002.png', 'dispatch-review_003.png', 'dispatch-review_004.png',
  ]);
  assert.deepEqual(names(collection, { format: 'png', document: 'document-2' }), ['dispatch-review_004.png']);
  assert.deepEqual(names(collection, { format: 'svg' }), ['dispatch-review.svg', 'dispatch-review_001.svg']);
});

test('collection selection reports both flat output ordinal and local tile number', async () => {
  const [selected] = await renderDocuments(source, { format: 'png', page: 3, renderer: 'excalidraw' });
  const first = parseDocumentSet(source).documents[0].diagram;
  const page = await renderPage(first, 3, { renderer: 'excalidraw' });
  assert.equal(selected.artifact.number, 3);
  assert.equal(selected.artifact.count, 5);
  assert.equal(selected.page.number, 3);
  assert.deepEqual(selected.page, page.page);
  assert.equal(selected.svg, page.svg);
  const [last] = descriptors(source, { format: 'png', page: 5 });
  assert.equal(last.sourceDocument.sourcePage.number, 2);
  assert.equal(last.page, 1);
});

test('named page collisions work for ordinary and selected descriptors', () => {
  const documents = documentSet()
    .document('tiles', dispatchGrid(), { outputName: 'review' })
    .document('single', pane('Approval'), { outputName: 'review_001' });
  assert.deepEqual(names(documents, { format: 'png' }), [
    'review.png','review_001.png','review_002.png','review_003.png','review_001_001.png',
  ]);
  assert.deepEqual(names(documents, { format: 'png', page: 5 }), ['review_001_001.png']);
  assert.throws(() => names(documents, { format: 'png', collisions: 'error' }), /more than once/);
  assert.deepEqual(names(documents, { format: 'png', page: 5, collisions: 'overwrite' }), ['review_001.png']);
});

test('an indexed selection reaches a large grid without enumerating earlier names', () => {
  const grid = diagram('class', { exportOptions: { pages: { columns: 2000, rows: 2000 } } }).class('Batch');
  const [last] = descriptors(grid.build(), { format: 'png', page: 4_000_000 });
  assert.equal(last.artifact.fileName, 'diagram_3999999.png');
  assert.equal(last.page, 4_000_000);
  assert.equal(last.artifact.count, 4_000_000);
});

test('semantic exports retain one independent artifact per source constituent', async () => {
  const rows = await exportXmiDocuments(source);
  assert.deepEqual(rows.map(row => row.artifact.fileName), ['dispatch-review.xmi', 'dispatch-review_001.xmi']);
  assert.deepEqual(rows.map(row => row.model.title), ['Parcel intake', 'Parcel transfer']);
});
