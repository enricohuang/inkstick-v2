import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { DiagramError, exportScxml, inkstickScxmlNamespace, scxmlNamespace } from '@inkstick/core';

const source = await readFile(new URL('../examples/state.ink', import.meta.url), 'utf8');
const read = xml => new DOMParser({ onError: (_level, error) => { throw new Error(error); } }).parseFromString(xml, 'application/xml');
const nodes = (doc, tag) => Array.from(doc.getElementsByTagNameNS(scxmlNamespace, tag));

test('SCXML preserves scoped State vertices, transitions and passive caption facts', () => {
  const result = exportScxml(source);
  const doc = read(result.xml);
  const root = doc.documentElement;
  assert.equal(root.namespaceURI, scxmlNamespace);
  assert.equal(root.getAttributeNS(inkstickScxmlNamespace, 'profile'), 'diagram');
  const open = nodes(doc, 'state').find(element => element.getAttribute('id') === 'Open');
  assert.equal(open.parentNode.getAttribute('id'), 'Pickup');
  const transition = nodes(doc, 'transition').find(element => element.getAttribute('target') === 'Open');
  const annotation = JSON.parse(transition.getAttributeNS(inkstickScxmlNamespace, 'edge'));
  assert.deepEqual([annotation.from, annotation.to, annotation.trigger, annotation.guard, annotation.effect],
    ['Check', 'Open', 'scan', 'code active', 'unlock']);
  assert.equal(nodes(doc, 'transition').length, result.transitionCount);
  assert.equal(doc.getElementsByTagNameNS(scxmlNamespace, 'script').length, 0);
});

test('SCXML allows explicit round-trip metadata and locates opaque captions in source', () => {
  const result = exportScxml(source, { metadata: true });
  const root = read(result.xml).documentElement;
  assert.equal(root.getAttributeNS(inkstickScxmlNamespace, 'source'), source);
  assert.deepEqual(JSON.parse(root.getAttributeNS(inkstickScxmlNamespace, 'model')), result.model);
  assert.ok(result.diagnostics.some(row => row.code === 'scxml-opaque-event' && row.location?.line === 6));
});

test('XML attributes safely retain quoted, Unicode and multiline captions', () => {
  const diagram = { version: 1, type: 'state', title: 'A "<B>" & C\nPrévu',
    nodes: [{ id: 'a', kind: 'state', label: 'A & B' }, { id: 'b', kind: 'state' }],
    edges: [{ from: 'a', to: 'b', kind: 'transition', label: 'Say "<go>" & wait\nPrévu' }] };
  const result = exportScxml(diagram);
  const doc = read(result.xml);
  assert.equal(doc.documentElement.getAttributeNS(inkstickScxmlNamespace, 'title'), diagram.title);
  assert.equal(nodes(doc, 'transition')[0].getAttribute('event'), diagram.edges[0].label);
  assert.match(result.xml, /&lt;go&gt;/);
  assert.throws(() => exportScxml({ ...diagram, title: 'bad\u0001data' }),
    error => error instanceof DiagramError && error.diagnostics.some(row => row.code === 'scxml-xml-character'));
});

test('SCXML rejects unsupported source families with a canonical diagnostic', () => {
  assert.throws(() => exportScxml({ version: 1, type: 'class', nodes: [{ id: 'a', kind: 'class' }] }),
    error => error instanceof DiagramError && error.diagnostics.some(row => row.code === 'scxml-family'));
});
