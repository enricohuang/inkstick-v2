import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import {
  createRenderFingerprint, parseUmlDiagramJson, prepareNativeClassViewArtifacts,
  projectNativeClassView, SemanticDataError, serializeUmlWorkspaceJson,
} from '@inkstick/core';
import { RenderFingerprintSchema } from '../dist/render-fingerprint.js';
import { libraryAssociationWorkspace } from '../examples/semantic/library-association-view.mjs';
import { libraryViewArtifacts } from '../examples/semantic/library-view-artifacts.mjs';

const bytes = entry => Buffer.from(entry.content, entry.encoding);
const member = (bundle, name) => bundle.files.find(entry => entry.fileName === name);
const json = (bundle, name) => JSON.parse(member(bundle, name).content);
const options = { showAssociations: true };

test('plain SVG artifacts include a matching workspace and projection with a self-excluding manifest', async () => {
  const workspace = libraryAssociationWorkspace();
  const bundle = await prepareNativeClassViewArtifacts(serializeUmlWorkspaceJson(workspace), 'loans', options);
  assert.deepEqual(bundle.files.map(entry => entry.fileName), ['view.svg', 'workspace.json', 'projection.json', 'manifest.json']);
  assert.deepEqual(json(bundle, 'workspace.json'), workspace);
  assert.equal(json(bundle, 'projection.json').associations[0].ends[0].end.ref, 'bookEnd');
  assert.deepEqual(json(bundle, 'manifest.json'), bundle.manifest);
  assert.ok(Object.isFrozen(bundle.files) && Object.isFrozen(bundle.manifest));
  assert.equal(bundle.manifest.files.some(entry => entry.fileName === 'manifest.json'), false);
  const svg = new DOMParser().parseFromString(member(bundle, 'view.svg').content, 'image/svg+xml');
  assert.match(svg.documentElement.textContent, /borrowed books/);
});

test('PNG byte count and canvas dimensions agree with the manifest', async () => {
  const bundle = await prepareNativeClassViewArtifacts(libraryAssociationWorkspace(), 'loans', {
    ...options, format: 'png', renderer: 'excalidraw',
  });
  const png = member(bundle, 'view.png');
  const decoded = bytes(png);
  assert.equal(png.mimeType, 'image/png');
  assert.equal(png.encoding, 'base64');
  assert.deepEqual([...decoded.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.equal(decoded.readUInt32BE(16), bundle.manifest.width);
  assert.equal(decoded.readUInt32BE(20), bundle.manifest.height);
  assert.equal(bundle.manifest.imageFormat, 'png');
});

test('all artifact hashes cover exactly the transported bytes', async () => {
  const bundle = await libraryViewArtifacts();
  for (const file of bundle.files) {
    const raw = bytes(file);
    assert.equal(file.sha256, createHash('sha256').update(raw).digest('hex'));
    assert.equal(file.bytes, raw.length);
  }
  for (const receipt of bundle.manifest.files) {
    const file = member(bundle, receipt.fileName);
    assert.deepEqual(receipt, { fileName: file.fileName, mimeType: file.mimeType, sha256: file.sha256, bytes: file.bytes });
  }
});

test('measured UMLDI artifacts share native ends, frame and mapping work', async () => {
  const bundle = await libraryViewArtifacts();
  const document = parseUmlDiagramJson(member(bundle, 'diagram.json').content);
  const sidecar = json(bundle, 'diagram-bindings.json');
  assert.equal(document.resources[0].uri, bundle.manifest.umlDi.diagram.resource);
  assert.equal(document.resources[0].elements[0].id, 'LibraryLoans');
  assert.deepEqual(sidecar.diagram, bundle.manifest.umlDi.diagram);
  assert.deepEqual(sidecar.work, bundle.manifest.umlDi.work);
  assert.deepEqual(sidecar.bindings.relationships.filter(item => item.kind === 'end-role').map(item => item.element.ref),
    ['bookEnd', 'memberEnd']);
});

test('render fingerprints are stable across JSON key order and sensitive to diagram content', () => {
  const model = projectNativeClassView(libraryAssociationWorkspace(), 'loans', options).diagram;
  const ordered = Object.fromEntries(Object.entries(model).reverse());
  const same = createRenderFingerprint(ordered);
  const baseline = createRenderFingerprint(model);
  assert.deepEqual(same, baseline);
  assert.equal(RenderFingerprintSchema.parse(baseline).version, 1);
  assert.notEqual(createRenderFingerprint({ ...model, seed: model.seed + 1 }).model, baseline.model);
  assert.equal(createRenderFingerprint(model, { renderer: 'excalidraw', format: 'png' }).engine, baseline.engine);
  assert.equal(createRenderFingerprint(model, { format: 'png', scale: 2 }).scale, 2);
});

test('the bundle fingerprint matches its canonical model and actual paint options', async () => {
  const bundle = await prepareNativeClassViewArtifacts(libraryAssociationWorkspace(), 'loans', {
    ...options, format: 'png', renderer: 'excalidraw',
  });
  const { diagram } = json(bundle, 'projection.json');
  assert.deepEqual(bundle.manifest.renderFingerprint, createRenderFingerprint(diagram, {
    renderer: 'excalidraw', format: 'png',
  }));
});

test('unsupported formats and unresolved workspaces reject artifact preparation', async () => {
  const workspace = libraryAssociationWorkspace();
  await assert.rejects(prepareNativeClassViewArtifacts(workspace, 'loans', { ...options, format: 'pdf' }),
    error => error instanceof SemanticDataError && error.diagnostics[0].code === 'native-artifact-format-unavailable');
  await assert.rejects(prepareNativeClassViewArtifacts(workspace, 'missing-view', options), SemanticDataError);
});
