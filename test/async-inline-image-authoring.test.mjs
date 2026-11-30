import assert from 'node:assert/strict';
import test from 'node:test';
import { compileDocumentSetAsync, compileTextAsync, inlineImage, parseTextAsync, validateDocumentSetAsync } from '@inkstick/core';

const art = '<svg viewBox="0 0 7 5"><path d="M1 1h5v3H1z"/></svg>';

test('an async include and image are awaited once in the normal text compiler', async () => {
  const calls = [];
  const result = await compileTextAsync('!include arrival.ink\nclass Gate', {
    sourceName: 'dock.ink',
    async include({ target }) {
      calls.push(target);
      return { id: 'arrival.ink', source: '!log included\ntitle Dock <img:signal.svg> <img:signal.svg>' };
    },
    async image({ source, from }) {
      calls.push([source, from]);
      return art;
    },
  });
  assert.equal(result.ok, true);
  assert.deepEqual(calls, ['arrival.ink', ['signal.svg', 'arrival.ink']]);
  assert.deepEqual(result.input.images, { 'signal.svg': inlineImage(art) });
  assert.deepEqual(result.preprocessed.logs.map(log => log.text), ['included']);
  assert.equal(result.sourceMap['images.signal.svg'].line, 2);
});

test('async image IO respects snapshots and works through public validation and parsing', async () => {
  const artCapture = inlineImage(art);
  const source = 'title Dock <img:signal.svg>\nclass Gate';
  const model = await parseTextAsync(source, {
    images: { 'signal.svg': artCapture }, async image() { assert.fail('supplied capture already answers'); },
  });
  assert.deepEqual(model.images, { 'signal.svg': artCapture });
  const packet = await validateDocumentSetAsync(source, { image: async () => art });
  assert.equal(packet.ok, true);
  assert.deepEqual(packet.documentSet.documents[0].diagram.images, model.images);
});

test('a packet resolves images separately and prefixes a failure with its document path', async () => {
  const source = '@startuml\n!log first\ntitle <img:first.svg>\nclass First\n@enduml\n@startuml\n!log second\ntitle <img:second.svg>\nclass Second\n@enduml';
  const result = await compileDocumentSetAsync(source, {
    async image({ source }) {
      if (source === 'second.svg') throw new Error('The second resource is unavailable.');
      return art;
    },
  });
  assert.equal(result.ok, false);
  assert.deepEqual(result.logs.map(log => log.text), ['first', 'second']);
  assert.equal(result.sourceMap['documents.0.diagram.images.first.svg'].line, 3);
  const diagnostic = result.diagnostics[0];
  assert.equal(diagnostic.path, 'documents.1.diagram.title');
  assert.equal(diagnostic.location.line, 8);
  assert.equal(diagnostic.sourceLine, 'title <img:second.svg>');
});
