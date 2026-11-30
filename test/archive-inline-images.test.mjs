import assert from 'node:assert/strict';
import test from 'node:test';
import { compileDocumentSet, compileText, createMemoryLibraryResolver, diagramImageUses, inlineImage, render, validate } from '@inkstick/core';
import { zipRecords } from './fixtures/zip-records.mjs';

const archive = members => zipRecords(Object.entries(members).map(([name, source]) => ({ name, source }))).bytes;
const north = '<svg viewBox="0 0 7 5"><path d="M1 1h5v3H1z"/></svg>';
const south = '<svg viewBox="0 0 9 6"><path d="M1 1h6v4H1z"/></svg>';
const annotated = 'Check <img:seal.svg> then <img:lost.svg>';
const library = createMemoryLibraryResolver({
  'north.zip': archive({
    'seal.svg': north,
    'north/entry.ink': 'class "North <img:seal.svg>" as North',
    'north/annotated.ink': `title\nSchedule\n${annotated}\nend title`,
    'north/seal.svg': north,
  }),
  'south.jar': archive({
    'south/entry.ink': 'class "South <img:seal.svg{scale=0.5}>" as South',
    'south/seal.svg': south,
  }),
});

test('identical relative filenames in different libraries capture independent keys and paint offline', async () => {
  const input = '!import north.zip\n!import south.jar\n!include north/entry.ink\n!include south/entry.ink';
  const compiled = compileText(input, { library, image: () => assert.fail('the archive owns both images') });
  assert.equal(compiled.ok, true);
  const uses = diagramImageUses(compiled.input, { richOnly: true });
  const [first, second] = uses.map(use => use.reference.source);
  assert.notEqual(first, second);
  assert.deepEqual([first, second].map(key => compiled.input.images[key].width), [7, 9]);
  assert.equal(uses[1].reference.scale, 0.5);
  assert.equal(compiled.sourceMap[`images.${first}`].file, 'archive:///north.zip/north/entry.ink');
  const { svg } = await render(JSON.parse(JSON.stringify(compiled.input)));
  assert.ok(svg.includes(`data-image="${first}"`) && svg.includes(`data-image="${second}"`));
});

test('root resources use an explicit loader before import fallback and capture once', () => {
  const input = '!import north.zip\ntitle <img:seal.svg> and <img:seal.svg>\nclass Dock';
  let calls = 0;
  const compiled = compileText(input, { library, image: () => { calls++; return south; } });
  assert.equal(compiled.ok, true);
  assert.deepEqual(compiled.input.images, { 'seal.svg': inlineImage(south) });
  assert.equal(calls, 1);
  const fromArchive = compileText(input, { library });
  assert.equal(fromArchive.ok, true);
  assert.match(fromArchive.input.title, /<img:archive-image:[a-f0-9]{64}>/);
  assert.equal(Object.keys(fromArchive.input.images).length, 1);
});

test('rewriting archive keys preserves the next image warning at the authored column', () => {
  const input = '!import north.zip\n!include north/annotated.ink\nclass Dock';
  const result = validate(input, { library });
  assert.equal(result.ok, true);
  assert.equal(result.diagnostics[0].code, 'rich-image-missing');
  assert.equal(result.diagnostics[0].location.file, 'archive:///north.zip/north/annotated.ink');
  assert.equal(result.diagnostics[0].location.line, 3);
  assert.equal(result.diagnostics[0].location.column, annotated.indexOf('<img:lost.svg>') + 1);
});

test('packet diagrams inherit imported libraries and each owns its captured catalog', () => {
  const input = '@startuml\n!import north.zip\ntitle <img:seal.svg>\nclass North\n@enduml\n@startuml\ntitle <img:seal.svg>\nclass South\n@enduml';
  const result = compileDocumentSet(input, { library });
  assert.equal(result.ok, true);
  const [first, second] = result.input.documents.map(entry => entry.diagram.images);
  assert.deepEqual(first, second);
  assert.notEqual(first, second);
  assert.equal(Object.values(first)[0].width, 7);
});
