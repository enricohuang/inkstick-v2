import assert from 'node:assert/strict';
import test from 'node:test';
import { compileText, extractDiagramMetadata, inlineImage, render, resolveDiagramImages } from '@inkstick/core';

const art = '<svg viewBox="0 0 10 8"><path d="M1 1h8v6H1z"/></svg>';

test('asynchronous capture does not replay source and preserves editable metadata', async () => {
  const source = '!log once\ntitle Gate <img:status.svg> <img:status.svg>\nclass Dispatch';
  const compiled = compileText(source, { sourceName: 'gate.ink' });
  assert.equal(compiled.ok, true);
  const calls = [];
  const result = await resolveDiagramImages(compiled.input, async request => {
    calls.push(request);
    return new TextEncoder().encode(art);
  }, { sourceMap: compiled.sourceMap });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].from, 'gate.ink');
  assert.equal(calls[0].location.column, 12);
  assert.equal(compiled.input.images, undefined);
  assert.deepEqual(result.images, { 'status.svg': inlineImage(art) });
  const { svg } = await render(result, { metadata: true });
  assert.equal(extractDiagramMetadata(svg).source, source);
  assert.match(svg, /data-image-definition="status\.svg"/);
});

test('asynchronous capture honors existing images, undefined responses and plain text scopes', async () => {
  const input = {
    title: '<img:status.svg> <img:missing.svg> <img:missing.svg>',
    textFormat: 'creole', header: { textFormat: 'plain', text: '<img:literal.svg>' },
    images: { 'status.svg': inlineImage(art) },
  };
  const calls = [];
  const result = await resolveDiagramImages(input, ({ source }) => { calls.push(source); });
  assert.deepEqual(calls, ['missing.svg']);
  assert.deepEqual(result.images, input.images);
  const plain = { title: '<img:literal.svg>', textFormat: 'plain' };
  assert.equal(await resolveDiagramImages(plain, () => assert.fail('plain strings are literal')), plain);
});

test('the resolver reports rejected captures with the physical caption origin', async () => {
  const source = 'title Yard <img:status.svg>\nclass Dock';
  const compiled = compileText(source, { sourceName: 'yard.ink' });
  assert.equal(compiled.ok, true);
  await assert.rejects(resolveDiagramImages(compiled.input, async () => {
    throw new Error('Image service unavailable.');
  }, { sourceMap: compiled.sourceMap, sources: { 'yard.ink': source } }), error => {
    const diagnostic = error.diagnostics[0];
    assert.equal(diagnostic.code, 'image-load');
    assert.equal(diagnostic.path, 'title');
    assert.equal(diagnostic.location.column, 12);
    assert.equal(diagnostic.sourceLine, 'title Yard <img:status.svg>');
    return true;
  });
});
