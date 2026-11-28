import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  excalidrawMimeType, extractDiagramMetadata, extractSource, parseDiagram, render, svgToExcalidraw,
} from '@inkstick/core';

const frame = content => '<svg xmlns="http://www.w3.org/2000/svg" width="220" height="160">' + content + '</svg>';
const drawables = scene => scene.elements.filter(element => element.customData.inkstick.kind !== 'document');

test('Measured source becomes deterministic editor geometry with an independent metadata carrier', async () => {
  const source = 'class Inventory\nclass Dispatch\nInventory --> Dispatch : requests';
  const rendered = await render(source, { renderer: 'excalidraw', metadata: true });
  const result = svgToExcalidraw(rendered.svg);
  assert.equal(result.scene.version, 2);
  assert.equal(result.scene.type, 'excalidraw');
  assert.equal(excalidrawMimeType, 'application/vnd.excalidraw+json');
  assert.deepEqual([result.width, result.height], [rendered.width, rendered.height]);
  assert.equal(svgToExcalidraw(rendered.svg).json, result.json);
  assert.ok(result.scene.elements[0].locked);
  assert.equal(new Set(result.scene.elements.map(element => element.id)).size, result.scene.elements.length);
  assert.ok(drawables(result.scene).some(element => element.type === 'text' && element.text === 'Inventory' && element.groupIds.length));
  assert.ok(drawables(result.scene).some(element => element.type === 'line' && element.groupIds.length));
  const model = parseDiagram(source);
  assert.deepEqual(extractDiagramMetadata(result.json).model, model);
  const variation = svgToExcalidraw((await render({ ...model, seed: model.seed + 1 }, { renderer: 'excalidraw' })).svg);
  const points = scene => drawables(scene).filter(element => element.type === 'line').map(element => element.points);
  assert.notDeepEqual(points(variation.scene), points(result.scene));
  const changed = JSON.parse(result.json);
  changed.elements.find(element => element.type === 'line').x += 25;
  const text = changed.elements.find(element => element.type === 'text');
  text.text = 'Edited in the editor';
  assert.deepEqual(extractDiagramMetadata(Buffer.from(JSON.stringify(changed))), result.sidecar.metadata);
  assert.equal(extractSource(JSON.stringify(changed)), source);
});

test('Native relative points start at the authored vertex even when later points extend left', () => {
  const { scene } = svgToExcalidraw(frame(
    '<svg x="10" y="20" width="100" height="80" viewBox="0 0 50 40">' +
    '<g data-edge="handoff" transform="translate(2 3)"><path d="M30 4 L4 4 L4 20" fill="none" stroke="red" stroke-width="2"/></g></svg>',
  ));
  const [line] = drawables(scene);
  assert.equal(line.type, 'line');
  assert.deepEqual([line.x, line.y, line.width, line.height], [74, 34, 52, 32]);
  assert.deepEqual(line.points, [[0, 0], [-52, 0], [-52, 32]]);
  assert.equal(line.strokeWidth, 4);
  assert.equal(line.customData.inkstick.owner.edge, 'handoff');
});

test('Open SVG fill contours become closed editor polygons with passive links and ownership', () => {
  const { scene } = svgToExcalidraw(frame(
    '<g data-edge="E" data-source-marker="none" data-target-marker="filled">' +
    '<a href="https://example.org/dispatch"><path d="M50 30 L90 50 L50 70" fill="black"/></a></g>',
  ));
  const [head] = drawables(scene);
  assert.equal(head.type, 'line');
  assert.equal(head.polygon, true);
  assert.equal(head.backgroundColor, '#000000');
  assert.deepEqual(head.points, [[0, 0], [40, 20], [0, 40], [0, 0]]);
  assert.equal(head.link, 'https://example.org/dispatch');
  assert.deepEqual(head.customData.inkstick.owner, { edge: 'E', 'source-marker': 'none', 'target-marker': 'filled' });
});

test('Dashes follow physical geometry without resketching and round dots keep their diameter', () => {
  const dots = svgToExcalidraw(frame(
    '<path d="M10 10 H26" fill="none" stroke="#ff000080" stroke-width="2" stroke-dasharray="0 4" stroke-linecap="round"/>',
  ));
  assert.deepEqual(drawables(dots.scene).map(element => [element.type, element.x, element.y, element.width]),
    Array.from({ length: 5 }, (_, index) => ['ellipse', 9 + 4 * index, 9, 2]));
  assert.ok(drawables(dots.scene).every(element => element.opacity === 128 / 255 * 100));
  const solid = svgToExcalidraw(frame(
    '<path d="M10 30 C20 10 45 50 70 30" fill="none" stroke="black" stroke-dasharray="1e-20 0"/>',
  ));
  const [path] = drawables(solid.scene);
  assert.ok(path.points.length > 4);
  assert.equal(path.roughness, 0);
  assert.equal(solid.sidecar.fallbacks.length, 0);
});

test('A bounded media island retains its owner while nearby lines and text stay editable', () => {
  const { scene, sidecar } = svgToExcalidraw(frame(
    '<defs><linearGradient id="g"><stop stop-color="red"/><stop offset="1" stop-color="blue"/></linearGradient></defs>' +
    '<metadata id="art-license">Workshop illustration terms</metadata>' +
    '<g data-node="bin"><rect x="10" y="20" width="30" height="40" fill="url(#g)"/></g>' +
    '<path d="M80 20 H115" stroke="black" fill="none"/>' +
    '<text x="120" y="80" fill="navy" font-family="Inkstick Excalifont" font-size="20">Bin</text>',
  ));
  const [island, line, text] = drawables(scene);
  assert.equal(island.type, 'image');
  assert.ok(island.width < 45 && island.height < 55);
  assert.match(scene.files[island.fileId].dataURL, /^data:image\/png;base64,iVBOR/);
  assert.deepEqual(sidecar.fallbacks, [{ elementId: island.id, reason: 'gradient or patterned paint', owner: { node: 'bin' } }]);
  assert.equal(sidecar.notices[0].text, 'Workshop illustration terms');
  assert.equal(line.type, 'line');
  assert.deepEqual([text.type, text.text, text.fontFamily, text.strokeColor], ['text', 'Bin', 5, '#000080']);
});

test('Composited opacity and nonrectangular clipping stay local to the affected branch', () => {
  const converted = svgToExcalidraw(frame(
    '<defs><clipPath id="circle"><circle cx="40" cy="40" r="18"/></clipPath></defs>' +
    '<g data-node="A" clip-path="url(#circle)"><rect x="18" y="18" width="50" height="50" fill="green"/></g>' +
    '<path d="M90 20 L140 20 L100 60 Z" opacity="0.5" fill="red" stroke="blue" stroke-width="5"/>' +
    '<path d="M150 70 H180" fill="none" stroke="black"/>',
  ));
  assert.deepEqual(converted.sidecar.fallbacks.map(fallback => [fallback.reason, fallback.owner]), [
    ['clipping, mask or filter', { node: 'A' }], ['atomic fill and stroke opacity', {}],
  ]);
  assert.deepEqual(drawables(converted.scene).map(element => [element.type, element.opacity]),
    [['image', 100], ['image', 100], ['line', 100]]);
});

test('Metadata extraction ignores deleted carriers and rejects ambiguous or unknown records', async () => {
  const rendered = await render('class Bin', { renderer: 'excalidraw', metadata: true });
  const result = svgToExcalidraw(rendered.svg);
  const deleted = JSON.parse(result.json);
  deleted.elements[0].isDeleted = true;
  assert.equal(extractDiagramMetadata(JSON.stringify(deleted)), undefined);
  const duplicate = JSON.parse(result.json);
  duplicate.elements.push(duplicate.elements[0]);
  assert.throws(() => extractDiagramMetadata(JSON.stringify(duplicate)), /ambiguous duplicate/);
  assert.throws(() => extractDiagramMetadata('{broken'), /valid JSON/);
  assert.throws(() => extractDiagramMetadata('{"type":"excalidraw","version":3,"elements":[]}'), /version must be 2/);
});

test('Unsupported raster scales, unbounded canvases and nonlocal assets fail before export', () => {
  assert.throws(() => svgToExcalidraw(frame('<rect width="30" height="20"/>'), { rasterScale: 9 }), /rasterScale/);
  assert.throws(() => svgToExcalidraw(frame('').replace('width="220"', 'width="1000001"')), /1000000 pixels/);
  assert.throws(() => svgToExcalidraw(frame('<image href="https://example.org/pixel.png" width="10" height="10"/>')), /embedded/);
  assert.throws(() => svgToExcalidraw(frame('<defs><g id="R"><use href="#R"/></g></defs><use href="#R"/>')), /cyclic/);
});
