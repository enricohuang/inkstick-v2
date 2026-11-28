import assert from 'node:assert/strict';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import {
  diagram, DiagramError, exportXmi, inkstickXmiNamespace, legacyXmiUmlNamespace,
  modernXmiNamespace, xmiIdentity,
} from '@inkstick/core';
import { lockerDrawing } from '../examples/drawing-state-xmi.mjs';

const parse = xml => new DOMParser({
  onError: (_level, error) => { throw new Error(error); },
}).parseFromString(xml, 'application/xml');
const all = doc => Array.from(doc.getElementsByTagName('*'));
const id = node => node.getAttributeNS(modernXmiNamespace, 'id');
const type = node => node.getAttributeNS(modernXmiNamespace, 'type');
const byId = (doc, value) => all(doc).find(row => id(row) === value);
const xmi = (kind, value) => xmiIdentity(kind, value);
const transition = (from, to, fields) => ({ from, to, kind: 'transition', ...fields });

function resolvedModern(doc) {
  const ids = all(doc).map(id).filter(Boolean);
  assert.equal(ids.length, new Set(ids).size);
  for (const element of all(doc).filter(row => type(row) === 'uml:Transition'))
    for (const field of ['source', 'target']) assert.ok(ids.includes(element.getAttribute(field)));
}

test('Region containment owns modern transitions at their common carrier level', () => {
  const result = exportXmi(lockerDrawing());
  const doc = parse(result.xml);
  assert.equal(result.regionCount, 2);
  assert.equal(result.transitionCount, 3);
  assert.equal(result.vertexCount, 5);
  const inner = byId(doc, xmi('region', 'node:cabinet'));
  const outer = byId(doc, xmi('region', 'implicit:machine'));
  assert.equal(inner.parentNode.getAttributeNS(modernXmiNamespace, 'id'), xmi('node', 'active'));
  assert.equal(byId(doc, xmi('edge', 'unlock')).parentNode, inner);
  assert.equal(byId(doc, xmi('edge', 'collected')).parentNode, outer);
  resolvedModern(doc);
});

test('opaque transition roles emit XML expressions and behavior with distinct identities', () => {
  const result = exportXmi(lockerDrawing());
  const doc = parse(result.xml);
  const edge = byId(doc, xmi('edge', 'unlock'));
  const edgeId = id(edge);
  assert.equal(byId(doc, xmi('expression', edgeId)).textContent.trim(), 'code = ticket');
  assert.equal(byId(doc, xmi('behavior', edgeId)).textContent.trim(), 'raise latch');
  assert.equal(edge.getAttribute('name'), 'code.entered [code = ticket] / raise latch');
  assert.equal(all(doc).some(row => ['uml:CallEvent', 'uml:SignalEvent'].includes(type(row))), false);
  assert.ok(result.diagnostics.some(row => row.code === 'xmi-state-trigger' && row.path === 'edges.1.trigger'));
});

test('modern connection points belong to their owning State and keep frame comments passive', () => {
  const model = { type: 'state', nodes: [
    { id: 'frame', kind: 'group', descriptionShape: 'frame', label: 'Pickup view' },
    { id: 'shell', kind: 'state', parent: 'frame', container: true },
    { id: 'entry', kind: 'entry-point', parent: 'shell' }, { id: 'reading', kind: 'state', parent: 'shell' },
  ], edges: [transition('entry', 'reading')] };
  const result = exportXmi(model);
  const doc = parse(result.xml);
  const entry = byId(doc, xmi('node', 'entry'));
  assert.equal(entry.nodeName, 'connectionPoint');
  assert.equal(id(entry.parentNode), xmi('node', 'shell'));
  const frame = byId(doc, xmi('node', 'frame'));
  assert.equal(type(frame), 'uml:Comment');
  assert.equal(frame.getAttribute('body'), 'Pickup view');
  assert.equal(result.commentCount, 1);
  assert.equal(result.pseudostateCount, 1);
  resolvedModern(doc);
});

test('legacy composite substate endpoints keep an Argo identity and refuse the modern carrier', () => {
  const model = { umlVersion: '1.5', type: 'state', nodes: [
    { id: 'open', kind: 'state' }, { id: 'cabinet', kind: 'region', parent: 'open' },
    { id: 'indicator', kind: 'region', parent: 'open' }, { id: 'outside', kind: 'state' },
    { id: 'read', kind: 'state', parent: 'cabinet' }, { id: 'dark', kind: 'state', parent: 'indicator' },
  ], edges: [transition('outside', 'cabinet', { guard: 'ready', effect: 'prepare' })] };
  const result = exportXmi(model, { dialect: 'argo' });
  const doc = parse(result.xml);
  const composite = all(doc).find(row => row.getAttribute('xmi.id') === xmi('node', 'cabinet'));
  assert.equal(composite.localName, 'CompositeState');
  const edge = doc.getElementsByTagNameNS(legacyXmiUmlNamespace, 'Transition').item(0);
  assert.equal(edge.getAttribute('target'), xmi('node', 'cabinet'));
  assert.equal(doc.getElementsByTagNameNS(legacyXmiUmlNamespace, 'BooleanExpression').item(0).getAttribute('body'), 'ready');
  assert.equal(doc.getElementsByTagNameNS(legacyXmiUmlNamespace, 'ActionExpression').item(0).getAttribute('body'), 'prepare');
  assert.throws(() => exportXmi(model, { dialect: 'star' }), error =>
    error instanceof DiagramError && error.diagnostics.some(row =>
      row.code === 'xmi-state-region-carrier' && row.path === 'edges.0.to'));
});

test('a cross-root transition has a diagnosed, deterministic carrier Region', () => {
  const model = { type: 'state', nodes: [
    { id: 'north', kind: 'region' }, { id: 'south', kind: 'region' },
    { id: 'from', kind: 'state', parent: 'north' }, { id: 'to', kind: 'state', parent: 'south' },
  ], edges: [transition('from', 'to')] };
  const result = exportXmi(model);
  const doc = parse(result.xml);
  assert.equal(id(byId(doc, xmi('edge', '@0')).parentNode), xmi('region', 'node:north'));
  assert.ok(result.diagnostics.some(row => row.code === 'xmi-state-transition-scope'));
  resolvedModern(doc);
});

test('geometry and renderer metadata do not affect primary State XMI bytes', () => {
  const input = lockerDrawing().build();
  const changed = { ...input, seed: 99, direction: 'up' };
  assert.equal(exportXmi(input).xml, exportXmi(changed).xml);
  const source = '[*] --> Locked\nstate Locked\nLocked --> Open : scan';
  const result = exportXmi(source, { metadata: true });
  const doc = parse(result.xml);
  const metadata = doc.getElementsByTagNameNS(inkstickXmiNamespace, 'metadata').item(0);
  assert.equal(metadata.getAttribute('source'), source);
  assert.deepEqual(JSON.parse(metadata.getAttribute('model')), result.model);
  assert.ok(result.diagnostics.some(row => row.code === 'xmi-state-trigger' && row.location.line === 3));
});

test('a State model with only presentation frames has no State XMI carrier', () => {
  const graph = diagram('state').node('group', 'guide', 'Guide', { descriptionShape: 'frame' });
  assert.throws(() => exportXmi(graph), error => error instanceof DiagramError &&
    error.diagnostics.some(row => row.code === 'xmi-state-empty'));
});
