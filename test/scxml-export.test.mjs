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

const chart = JSON.parse(await readFile(new URL('../examples/statechart.json', import.meta.url), 'utf8'));
const statechart = input => exportScxml(input, { profile: 'statechart' });
const error = code => reason => reason instanceof DiagramError && reason.diagnostics.some(row => row.code === code);

test('the statechart profile maps root and scoped defaults, history and final states', () => {
  const result = statechart(chart);
  const doc = read(result.xml);
  const queued = nodes(doc, 'state').find(element => element.getAttribute('id') === 'Queued');
  const unchecked = nodes(doc, 'state').find(element => element.getAttribute('id') === 'Unchecked');
  assert.equal(doc.documentElement.getAttribute('initial'), 'Queued');
  assert.equal(queued.getAttribute('initial'), unchecked.getAttribute('id'));
  const [history] = nodes(doc, 'history');
  assert.equal(history.getAttribute('type'), 'shallow');
  assert.equal(history.getElementsByTagNameNS(scxmlNamespace, 'transition')[0].getAttribute('target'), 'Unchecked');
  assert.equal(nodes(doc, 'final').length, 1);
  assert.equal(nodes(doc, 'transition').find(element => element.getAttribute('event') === 'barcode.accepted').getAttribute('target'),
    'Checked');
  const receipt = JSON.parse(doc.documentElement.getAttributeNS(inkstickScxmlNamespace, 'initial'));
  assert.equal(receipt.node.kind, 'initial');
  assert.equal(receipt.edge.to, 'Queued');
});

test('parallel State ownership is independent of the visual Region orientation', () => {
  const input = {
    type: 'state', nodes: [
      { id: 'active', kind: 'state', container: true },
      { id: 'door', kind: 'region', parent: 'active' },
      { id: 'closed', kind: 'state', parent: 'door' },
      { id: 'lamp', kind: 'region', parent: 'active' },
      { id: 'dark', kind: 'state', parent: 'lamp' },
    ],
  };
  const base = statechart(input).xml;
  assert.equal(nodes(read(base), 'parallel').length, 1);
  for (const regionLayout of ['stacked', 'side-by-side']) {
    const variant = { ...input, nodes: [{ ...input.nodes[0], regionLayout }, ...input.nodes.slice(1)] };
    assert.equal(statechart(variant).xml, base);
  }
});

test('deep and shallow History require different actual ownership of the default target', () => {
  const input = { type: 'state', nodes: [
    { id: 'active', kind: 'state' },
    { id: 'saved', kind: 'deep-history', parent: 'active' },
    { id: 'reading', kind: 'state', parent: 'active' },
    { id: 'scanner', kind: 'state', parent: 'reading' },
  ], edges: [{ from: 'saved', to: 'scanner', kind: 'transition' }] };
  assert.equal(nodes(read(statechart(input).xml), 'history')[0].getAttribute('type'), 'deep');
  input.nodes[1].kind = 'history';
  assert.throws(() => statechart(input), error('scxml-history'));
});

test('strict refusals keep source positions and preserve passive guards and effects for diagram export', () => {
  assert.throws(() => statechart(source), reason => reason instanceof DiagramError &&
    reason.diagnostics.some(row => row.code === 'scxml-behavior' && row.location?.line === 2) &&
    reason.diagnostics.some(row => row.code === 'scxml-expression' && row.location?.line === 6));
  const cases = [
    ['[*] --> Waiting : arriving', 'scxml-initial-event'],
    ['state Waiting\nWaiting --> Ready : two words', 'scxml-event'],
    [{ type: 'state', nodes: [{ id: 'H', kind: 'history' }, { id: 'Waiting', kind: 'state' }],
      edges: [{ from: 'H', to: 'Waiting', kind: 'transition' }] }, 'scxml-history'],
    [{ type: 'state', nodes: [{ id: 'Gate', kind: 'choice' }, { id: 'Ready', kind: 'state' }],
      edges: [{ from: 'Gate', to: 'Ready', kind: 'transition' }] }, 'scxml-unsupported'],
  ];
  for (const [text, code] of cases) assert.throws(() => statechart(text), error(code));
  assert.match(exportScxml(source).xml, /code active/);
});

test('a default History cycle cannot publish a statechart', () => {
  const input = { type: 'state', nodes: [
    { id: 'active', kind: 'state' },
    { id: 'left', kind: 'history', parent: 'active' },
    { id: 'right', kind: 'history', parent: 'active' },
    { id: 'ready', kind: 'state', parent: 'active' },
  ], edges: [
    { from: 'left', to: 'right', kind: 'transition' },
    { from: 'right', to: 'left', kind: 'transition' },
  ] };
  assert.throws(() => statechart(input), error('scxml-default-cycle'));
});
