import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deflateRawSync, deflateSync } from 'node:zlib';
import { encodePlantUmlSource, extractDiagramMetadata, extractSource, ImageMetadataError, maxMetadataBytes,
  svgToPng, withPngMetadata, withSvgMetadata } from '@inkstick/core';
import { pngChunk, pngSignature, readPngChunks } from '../dist/png-chunks.js';

const plain = '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="6"><metadata id="other">retain</metadata><rect width="8" height="6" fill="#456"/></svg>';
const pixels = svgToPng(plain);
const source = '\uFEFFGate -> Desk: café 🔑\r\n';
const record = { version: 1, producer: 'inkstick', model: { value: 42 }, source,
  expandedSource: 'Gate -> Desk: café 🔑\n', renderer: 'excalidraw',
  document: { id: 'intake', number: 2, count: 4, sourcePage: { group: 'intake', number: 1, count: 2 } } };

const code = expected => error => error instanceof ImageMetadataError && error.code === expected;
const place = fragment => plain.replace('</svg>', fragment + '</svg>');
const fromRecord = data => place('<metadata id="inkstick-source" data-encoding="deflate-base64">' +
  deflateRawSync(Buffer.from(JSON.stringify(data))).toString('base64') + '</metadata>');
function addChunks(...chunks) {
  const records = [...readPngChunks(pixels)];
  const index = records.findIndex(chunk => chunk.type === 'IDAT');
  const bytes = records.map(chunk => chunk.bytes);
  bytes.splice(index, 0, ...chunks);
  return Buffer.concat([pngSignature, ...bytes]);
}

test('SVG and PNG round-trip original and expanded source, canonical model and document identity', () => {
  for (const image of [withSvgMetadata(plain, record), withPngMetadata(pixels, record)]) {
    assert.deepEqual(extractDiagramMetadata(image), record);
    assert.equal(extractSource(image), source);
    assert.equal(extractSource(image, { expanded: true }), record.expandedSource);
  }
  const svg = withSvgMetadata(plain, record);
  const view = Buffer.from('suffix' + svg).subarray(6);
  assert.deepEqual(extractDiagramMetadata(view), record);
});

test('replacing owned source records leaves other SVG metadata and all PNG pixel chunks intact', () => {
  const svg = withSvgMetadata(plain, record);
  assert.equal(withSvgMetadata(svg, record), svg);
  assert.match(svg, /<metadata id="other">retain<\/metadata>/);
  const unrelated = pngChunk('tEXt', Buffer.from('Comment\0retained', 'latin1'));
  const original = addChunks(unrelated);
  const png = withPngMetadata(original, record);
  assert.deepEqual(withPngMetadata(png, record), png);
  assert.deepEqual([...readPngChunks(png)].filter(chunk => chunk.type !== 'iTXt'),
    [...readPngChunks(original)]);
});

test('native SVG markers decode standalone and unwrapped source without invented model data', () => {
  const source = '@startuml\n  Gate -> Desk: payload\n@enduml\n';
  const hex = encodePlantUmlSource(source, 'hex');
  const legacy = encodePlantUmlSource('Gate -> Desk: payload');
  assert.deepEqual(extractDiagramMetadata(place(`<?plantuml-src ${hex}?>`)),
    { version: 1, producer: 'plantuml', source });
  assert.equal(extractSource(place(`<!-- SRC=[${legacy}] -->`)), '@startuml\nGate -> Desk: payload\n@enduml\n');
});

test('native PNG recovers both envelopes in Latin-1 and compressed or plain UTF-8', () => {
  const source = '@startuml\r\n  Gate -> Desk: café\r\n@enduml\r\n';
  const expandedSource = '@startuml\nGate -> Desk: café\n@enduml\n';
  const raw = source + expandedSource + 'Release footer';
  const text = Buffer.from(raw, 'latin1');
  const utf8 = Buffer.from(raw);
  const carriers = [
    pngChunk('tEXt', Buffer.concat([Buffer.from('plantuml\0'), text])),
    pngChunk('zTXt', Buffer.concat([Buffer.from('plantuml\0\0'), deflateSync(text)])),
    pngChunk('iTXt', Buffer.concat([Buffer.from('plantuml\0\0\0en\0Source\0'), utf8])),
    pngChunk('iTXt', Buffer.concat([Buffer.from('plantuml\0\x01\0\0\0'), deflateSync(utf8)])),
  ];
  for (const chunk of carriers)
    assert.deepEqual(extractDiagramMetadata(addChunks(chunk)), { version: 1, producer: 'plantuml', source, expandedSource });
});

test('model-only records reject text extraction and NUL source remains in the PNG JSON record', () => {
  const image = withPngMetadata(pixels, { version: 1, producer: 'inkstick', model: record.model });
  assert.equal(extractDiagramMetadata(plain), undefined);
  assert.equal(extractDiagramMetadata(pixels), undefined);
  assert.throws(() => extractSource(image), code('metadata-missing'));
  const nullImage = withPngMetadata(pixels, { version: 1, producer: 'inkstick', source: 'a\0b' });
  assert.equal(extractSource(nullImage), 'a\0b');
  assert.equal([...readPngChunks(nullImage)].filter(chunk => chunk.type === 'iTXt').length, 1);
});

test('record validation distinguishes version, schema and framing errors', () => {
  assert.throws(() => extractDiagramMetadata(fromRecord({ ...record, version: 2 })), code('metadata-unsupported'));
  assert.throws(() => extractDiagramMetadata(fromRecord({ ...record, extra: true })), code('metadata-malformed'));
  assert.throws(() => extractDiagramMetadata(fromRecord({ version: 1, producer: 'inkstick' })), code('metadata-malformed'));
  const svg = withSvgMetadata(plain, record);
  assert.throws(() => extractDiagramMetadata(svg.replace('deflate-base64', 'other')), code('metadata-unsupported'));
  assert.throws(() => extractDiagramMetadata(place('<metadata id="inkstick-source">truncated')), code('metadata-malformed'));
  assert.throws(() => extractDiagramMetadata(place('<!--SRC=[truncated')), code('metadata-malformed'));
});

test('duplicate and malformed source chunks and incompatible compression are refused', () => {
  const token = encodePlantUmlSource(source);
  assert.throws(() => extractDiagramMetadata(place(`<?plantuml-src ${token}?><!--SRC=[${token}]-->`)), code('metadata-malformed'));
  const text = pngChunk('tEXt', Buffer.from('plantuml\0text'));
  assert.throws(() => extractDiagramMetadata(addChunks(text, text)), code('metadata-malformed'));
  for (const [chunk, expected] of [
    ['plantuml\0\x01\x01\0\0x', 'metadata-unsupported'],
    ['plantuml\0\x02\0\0\0x', 'metadata-malformed'],
    ['plantuml\0\0\0en', 'metadata-malformed'],
  ]) {
    assert.throws(() => extractDiagramMetadata(addChunks(pngChunk('iTXt', Buffer.from(chunk)))), code(expected));
  }
});

test('expanded SVG metadata is bounded before parsing JSON', () => {
  const compressed = deflateRawSync(Buffer.alloc(maxMetadataBytes + 1, 65)).toString('base64');
  const svg = place(`<metadata id="inkstick-source" data-encoding="deflate-base64">${compressed}</metadata>`);
  assert.throws(() => extractDiagramMetadata(svg), code('metadata-limit'));
});
