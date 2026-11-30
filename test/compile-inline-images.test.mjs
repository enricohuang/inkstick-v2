import assert from 'node:assert/strict';
import test from 'node:test';
import { compileDocumentSet, compileText, compileTextAsync, inlineImage, render, validate } from '@inkstick/core';

const artwork = '<svg viewBox="0 0 6 4"><path d="M1 1h4v2H1z" fill="#305d75"/></svg>';
const snapshot = inlineImage(artwork);

test('captures used sources once, after preprocessing has located an included title', async () => {
  const calls = [];
  const result = compileText('!include annex/manifest.ink\nclass Dock', {
    sourceName: '/local/dock.ink',
    include: () => ({ id: '/local/annex/manifest.ink', source: 'title Dock <img:map.svg> <img:map.svg>' }),
    image: request => { calls.push(request); return new TextEncoder().encode(artwork); },
  });
  assert.equal(result.ok, true);
  assert.equal(calls.length, 1);
  const { source, from, location } = calls[0];
  assert.equal(source, 'map.svg');
  assert.equal(from, '/local/annex/manifest.ink');
  assert.deepEqual(location, {
    file: from, line: 1, column: 12,
    expansionTrace: [{ file: '/local/dock.ink', line: 1, column: 1 }],
  });
  assert.deepEqual(result.sourceMap['images.map.svg'], location);
  assert.deepEqual(result.input.images, { 'map.svg': snapshot });
  assert.match((await render(result.input)).svg, /data-image-definition="map\.svg"/);
  assert.equal(calls.length, 1);
});

test('a supplied capture takes precedence and authored data URLs require no resolver', async () => {
  const data = 'data:image/svg+xml,' + encodeURIComponent(artwork);
  const result = await compileTextAsync(`title <img:map.svg> <img:${data}>\nclass Dock`, {
    images: { 'map.svg': snapshot, 'unused.svg': snapshot },
    image: () => assert.fail('both sources can be captured directly'),
  });
  assert.equal(result.ok, true);
  assert.deepEqual(result.input.images, { 'map.svg': snapshot, [data]: snapshot });
  assert.deepEqual(validate(result.input).diagnostics, []);
});

test('locates a loader failure and keeps the expansion logs', () => {
  const result = compileText('!log before\ntitle Dock <img:missing.svg>\nclass Dock', {
    image() { throw new Error('Image fixture unavailable.'); },
  });
  assert.equal(result.ok, false);
  assert.deepEqual(result.logs.map(log => log.text), ['before']);
  const failure = result.diagnostics[0];
  assert.equal(failure.code, 'image-load');
  assert.equal(failure.path, 'title');
  assert.equal(failure.location.line, 2);
  assert.equal(failure.location.column, 12);
  assert.equal(failure.sourceLine, 'title Dock <img:missing.svg>');
});

test('packet captures and source origins stay local to each envelope', () => {
  const text = '@startuml\ntitle <img:north.svg>\nclass North\n@enduml\n@startuml\ntitle <img:south.svg>\nclass South\n@enduml';
  const result = compileDocumentSet(text, { image: () => artwork });
  assert.equal(result.ok, true);
  assert.deepEqual(result.input.documents.map(entry => Object.keys(entry.diagram.images)), [['north.svg'], ['south.svg']]);
  assert.equal(result.sourceMap['documents.1.diagram.images.south.svg'].line, 6);
  assert.deepEqual(result.logs, []);
});
