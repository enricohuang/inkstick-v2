import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  compileText, diagram, extractDiagramMetadata, extractSource, parseDocumentSet, parseText, render,
  renderDocuments, renderPage, renderPages, renderPng, renderSvg, svgToPng, validate,
} from '@inkstick/core';
import { readPngChunks } from '../dist/png-chunks.js';

const source = '\uFEFFDesk -> Locker: café 🔑\r\nLocker --> Desk: ready\r\n';
const owned = /<metadata id="inkstick-source"[^>]*>[^<]*<\/metadata>|<\?plantuml-src[^?]*\?>/g;

test('default and opt-in render use the same canonical model and exact SVG drawing for both backends', async () => {
  for (const renderer of ['inkstick', 'excalidraw']) {
    const plain = await render(source, { renderer });
    const attached = await render(source, { renderer, metadata: true });
    assert.equal(extractDiagramMetadata(plain.svg), undefined);
    assert.ok(attached.svg.replace(owned, '').trimEnd() === plain.svg.trimEnd(), 'Metadata preserves the SVG drawing');
    assert.deepEqual(extractDiagramMetadata(attached.svg), {
      version: 1, producer: 'inkstick', source, renderer,
      model: parseText(source), expandedSource: source.slice(1).replaceAll('\r\n', '\n'),
    });
  }
});

test('compiled and validated models retain text without putting it in canonical JSON', async () => {
  const compiled = compileText(source);
  assert.equal(compiled.ok, true);
  for (const input of [compiled.input, parseText(source), validate(source).diagram]) {
    const first = await renderSvg(input, { metadata: true });
    assert.equal(extractSource(first), source);
    const detached = JSON.parse(JSON.stringify(input));
    const second = await renderSvg(detached, { metadata: true });
    assert.equal(extractDiagramMetadata(second).source, undefined);
  }
  const builder = diagram('sequence').participant('desk', 'Desk').participant('locker', 'Locker').message('desk', 'locker', 'Ready');
  const png = await renderPng(builder, { metadata: true });
  assert.deepEqual(extractDiagramMetadata(png).model, builder.build());
  assert.equal(extractDiagramMetadata(png).source, undefined);
});

test('PNG metadata and density coexist without changing the compressed image data', async () => {
  const text = 'skinparam dpi 144\n' + source.slice(1);
  const a = await renderPng(text, { scale: 1.5 });
  const b = await renderPng(text, { scale: 1.5, metadata: true });
  const contents = bytes => [...readPngChunks(bytes)].filter(chunk => chunk.type !== 'iTXt').map(chunk => chunk.bytes);
  assert.deepEqual(contents(a), contents(b));
  assert.equal(extractSource(b), text);
  assert.deepEqual(b, svgToPng(await renderSvg(text, { metadata: true }), { scale: 1.5 }));
});

test('logical pages and cropped physical tiles retain the complete canonical interaction', async () => {
  const text = 'footer %page% of %lastpage%\nDesk -> Locker: first\nnewpage Second\nLocker --> Desk: next';
  const model = parseText(text);
  model.exportOptions = { pages: { columns: 2, rows: 2 } };
  const pages = await renderPages(model, { renderer: 'excalidraw', metadata: true });
  assert.equal(pages.length, 8);
  for (const page of [pages[0], pages.at(-1)]) {
    const result = extractDiagramMetadata(page.svg);
    assert.deepEqual(result.model, model);
    assert.equal(result.source, text);
    assert.deepEqual(extractDiagramMetadata(svgToPng(page.svg)), result);
  }
  assert.equal((await renderPage(model, 5, { metadata: true })).page.logical.title, 'Second');
});

test('named documents carry the source packet, scoped expanded reader input and identity', async () => {
  const text = '@startuml(id=first) pickup\nDesk -> Locker: scan\n@enduml\n@startuml(id=second) parcel\nclass Record\n@enduml\n';
  const [page] = await renderDocuments(text, { document: 'second', metadata: true });
  const metadata = extractDiagramMetadata(page.svg);
  assert.deepEqual(metadata.document, page.sourceDocument);
  assert.equal(metadata.source, text);
  assert.equal(metadata.expandedSource, '\n\n\n@startuml\nclass Record\n@enduml\n');
  assert.deepEqual(parseText(metadata.expandedSource), metadata.model);
  const collection = parseDocumentSet(text);
  assert.deepEqual(extractDiagramMetadata(await renderSvg(collection.documents[1].diagram, { metadata: true })), metadata);
  const [canonical] = await renderDocuments(JSON.parse(JSON.stringify(collection)), { document: 'second', metadata: true });
  assert.deepEqual(extractDiagramMetadata(canonical.svg).document, page.sourceDocument);
  assert.equal(extractDiagramMetadata(canonical.svg).source, undefined);
});
