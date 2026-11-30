import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import {
  compileDocumentSetAsync, compileText, compileTextAsync, createMemoryLibraryResolver, extractDiagramMetadata,
  inlineImage, render, resolveDiagramImages, validate, validateAsync,
} from '@inkstick/core';

const asset = '<svg viewBox="0 0 20 16"><path fill="#14824e" d="M0 0h20v16H0z"/></svg>';
const input = `title
{{
!include parcel.ink
}}
end title
class Host`;
const included = { id: 'catalog/parcel.ink', source: 'title Seal <img:status.svg>\nclass Parcel' };
const locationPath = 'subdiagrams.subdiagram_1.diagram';
const media = compilation => compilation.input.subdiagrams.subdiagram_1.diagram.images;

test('sync and async child image requests preserve physical include-file coordinates', async () => {
  const captures = [];
  const settings = { sourceName: 'host.ink', include: () => included, image: request => { captures.push(request); return asset; } };
  const sync = compileText(input, settings);
  const async = await compileTextAsync(input, { ...settings, image: async request => settings.image(request) });
  assert.equal(sync.ok, true);
  assert.equal(async.ok, true);
  assert.equal(captures.length, 2);
  for (const { source, from, location } of captures) {
    assert.equal(source, 'status.svg');
    assert.equal(from, included.id);
    assert.equal(location.file, included.id);
    assert.equal(location.line, 1);
    assert.equal(location.column, 12);
  }
  assert.equal(sync.input.images, undefined);
  assert.deepEqual(media(sync), { 'status.svg': inlineImage(asset) });
  assert.deepEqual(media(async), media(sync));
  assert.equal(async.sourceMap[locationPath + '.images.status.svg'].file, included.id);
  assert.ok(!sync.diagnostics.some(row => row.code === 'rich-image-missing'));
  assert.ok((await validateAsync(input, settings)).ok);
});

test('nested asset replays leave the source snapshot and parent resource ownership intact', async () => {
  const source = 'title\n{{\ntitle\n{{\ntitle <img:status.svg>\nclass Deep\n}}\nend title\nclass Parent\n}}\nend title\nclass Root';
  const compiled = compileText(source);
  assert.equal(compiled.ok, true);
  const supplied = await resolveDiagramImages(compiled.input, async request => request.source === 'status.svg' ? asset : undefined,
    { sourceMap: compiled.sourceMap });
  const before = compiled.input.subdiagrams.subdiagram_1.diagram.subdiagrams.subdiagram_1.diagram;
  const after = supplied.subdiagrams.subdiagram_1.diagram.subdiagrams.subdiagram_1.diagram;
  assert.equal(before.images, undefined);
  assert.deepEqual(after.images, { 'status.svg': inlineImage(asset) });
  assert.equal(supplied.images, undefined);
  assert.equal(supplied.subdiagrams.subdiagram_1.diagram.images, undefined);
  const rendered = await render(supplied, { metadata: true });
  assert.equal(extractDiagramMetadata(rendered.svg).source, source);
});

test('an included archive member resolves its own child artwork before external loaders', async () => {
  const pack = await readFile(new URL('../examples/image-assets/dispatch-caption-pack.zip', import.meta.url));
  const library = createMemoryLibraryResolver({ 'dispatch.zip': pack });
  const source = '@startuml\n!import dispatch.zip\ntitle\n{{\n!include dispatch/checkpoint.ink\n}}\nend title\nclass Host\n@enduml';
  const resolved = await compileDocumentSetAsync(source, { library, image: () => assert.fail('The owning member has this asset.') });
  assert.equal(resolved.ok, true);
  const child = resolved.input.documents[0].diagram.subdiagrams.subdiagram_1.diagram;
  const [id] = Object.keys(child.images);
  assert.match(id, /^archive-image:[a-f0-9]{64}$/);
  assert.equal(child.images[id].width, 12);
  assert.match(child.nodes[0].label, new RegExp(id));
  const replay = (await render(resolved.input.documents[0].diagram, { metadata: true })).svg;
  assert.equal(extractDiagramMetadata(replay).model.subdiagrams.subdiagram_1.diagram.images[id].width, 12);
});

test('child resolver errors retain full model paths and physical source excerpts', async () => {
  const settings = { sourceName: 'host.ink', include: () => included, image: () => { throw new Error('Local asset unavailable'); } };
  const values = [compileText(input, settings), await compileTextAsync(input, settings)];
  for (const result of values) {
    assert.equal(result.ok, false);
    const issue = result.diagnostics[0];
    assert.equal(issue.code, 'image-load');
    assert.equal(issue.path, locationPath + '.title');
    assert.equal(issue.location.file, included.id);
    assert.equal(issue.sourceLine, 'title Seal <img:status.svg>');
  }
  const unresolved = validate(input, { sourceName: settings.sourceName, include: settings.include });
  assert.deepEqual(unresolved.diagnostics.filter(row => row.code === 'rich-image-missing').map(row => row.path), [locationPath + '.title']);

  const cyclic = { subdiagrams: {} };
  cyclic.subdiagrams.child = { diagram: cyclic };
  await assert.rejects(resolveDiagramImages(cyclic, () => assert.fail('Cyclic models do not call a resolver.')),
    error => error.diagnostics[0].code === 'subdiagram-budget');
});
