import assert from 'node:assert/strict';
import test from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import {
  diagram, DiagramError, exportXmi, inkstickXmiNamespace, legacyXmiUmlNamespace,
  sequenceXmiNamespace, sequenceXmiUmlNamespace, xmiIdentity,
} from '@inkstick/core';
import { pickupInteraction } from '../examples/drawing-sequence-xmi.mjs';

const parse = xml => new DOMParser({
  onError: (_level, message) => { throw new Error(message); },
}).parseFromString(xml, 'application/xml');
const typed = (doc, type) => Array.from(doc.getElementsByTagName('*')).filter(
  row => row.getAttributeNS(sequenceXmiNamespace, 'type') === 'uml:' + type,
);
const modernId = element => element.getAttributeNS(sequenceXmiNamespace, 'id');
const occurrence = (path, side) => xmiIdentity('occurrence', path + ':' + side);
const conversation = options => diagram('sequence', options).participant('A').participant('B');

function resolvedModern(doc) {
  const elements = Array.from(doc.getElementsByTagName('*'));
  const ids = elements.map(modernId).filter(Boolean);
  assert.equal(ids.length, new Set(ids).size);
  for (const element of elements) for (const field of [
    'sendEvent', 'receiveEvent', 'covered', 'message', 'execution', 'start', 'finish', 'annotatedElement',
  ]) {
    for (const reference of (element.getAttribute(field) ?? '').split(/\s+/).filter(Boolean))
      assert.ok(ids.includes(reference), field + '=' + reference);
  }
}

const noteLabel = 'Inspect [[manual the receipt]]\nRecord & confirm';
const noteOptions = { shape: 'hexagon', position: 'across', link: { href: 'checklist', tooltip: 'Review the receipt' } };
const nestedNote = conversation({ textFormat: 'creole' })
  .fragment('opt', [{ guard: 'Ready', build: branch => branch.note(['B', 'A'], noteLabel, noteOptions) }])
  .message('A', 'B', 'File');
const noteSnapshot = { type: 'note', over: ['B', 'A'], label: noteLabel };

for (const dialect of ['standard', 'star', 'script']) {
  test(`${dialect} projects a nested Sequence note as an owned Comment with Lifeline ID references`, () => {
    const result = exportXmi(nestedNote, { dialect });
    const doc = parse(result.xml);
    const [comment] = typed(doc, 'Comment');
    assert.equal(comment.localName, 'ownedComment');
    assert.equal(comment.parentNode.localName, 'operand');
    assert.equal(modernId(comment), xmiIdentity('event', 'events.0.operands.0.events.0'));
    assert.equal(comment.getAttribute('body'), 'Inspect the receipt\nRecord & confirm');
    assert.equal(comment.getAttribute('annotatedElement'),
      [xmiIdentity('participant', 'B'), xmiIdentity('participant', 'A')].join(' '));
    assert.deepEqual(JSON.parse(comment.getAttributeNS(inkstickXmiNamespace, 'data')), noteSnapshot);
    assert.equal(result.messageCount, 1);
    assert.equal(result.occurrenceCount, 2);
    resolvedModern(doc);
  });
}

test('emits an Interaction Comment between the surrounding message occurrences', () => {
  const built = conversation().message('A', 'B', 'Start').note('B', 'Review').message('B', 'A', 'Finish');
  const result = exportXmi(built);
  const doc = parse(result.xml);
  const [comment] = typed(doc, 'Comment');
  assert.equal(comment.parentNode.getAttributeNS(sequenceXmiNamespace, 'type'), 'uml:Interaction');
  const siblings = Array.from(comment.parentNode.childNodes).filter(entry => entry.nodeType === 1);
  const index = siblings.indexOf(comment);
  assert.equal(modernId(siblings[index - 1]), occurrence('events.0', 'receive'));
  assert.equal(modernId(siblings[index + 1]), occurrence('events.2', 'send'));
  assert.equal(result.occurrenceCount, 4);
});

test('the Argo carrier includes a Collaboration Comment and tagged participant data', () => {
  const result = exportXmi(nestedNote, { dialect: 'argo' });
  const doc = parse(result.xml);
  const comment = doc.getElementsByTagNameNS(legacyXmiUmlNamespace, 'Comment')[0];
  assert.equal(comment.parentNode.parentNode.localName, 'Collaboration');
  assert.equal(comment.getAttribute('xmi.id'), xmiIdentity('event', 'events.0.operands.0.events.0'));
  assert.equal(comment.getAttribute('body'), 'Inspect the receipt\nRecord & confirm');
  const tag = comment.getElementsByTagNameNS(legacyXmiUmlNamespace, 'TaggedValue')[0];
  assert.deepEqual(JSON.parse(tag.getAttribute('value')), noteSnapshot);
});

test('view-only fragments carry their note data in the enclosing snapshot', () => {
  const built = conversation().fragment('opt', [{ build: branch => branch.note('A', 'Read the instruction') }], { viewOnly: true });
  const result = exportXmi(built);
  assert.equal(typed(parse(result.xml), 'Comment').length, 0);
  assert.ok(result.xml.includes('Read the instruction'));
  assert.ok(result.diagnostics.some(diagnostic => diagnostic.code === 'xmi-fragment-view-only'));
});

test('optional XMI metadata retains complete note presentation and link options', () => {
  const model = nestedNote.build();
  for (const dialect of ['standard', 'argo']) {
    const doc = parse(exportXmi(model, { dialect, metadata: true }).xml);
    const entry = doc.getElementsByTagNameNS(inkstickXmiNamespace, 'metadata')[0];
    const note = JSON.parse(entry.getAttribute('model')).events[0].operands[0].events[0];
    assert.deepEqual(note, { ...noteSnapshot, ...noteOptions });
  }
});

test('escapes XML punctuation and preserves literal and empty note captions', () => {
  const result = exportXmi(conversation().note('B', 'Plan <pending> & "signed" [[manual]]').note('A', ''));
  const [written, empty] = typed(parse(result.xml), 'Comment');
  assert.equal(written.getAttribute('body'), 'Plan <pending> & "signed" [[manual]]');
  assert.equal(empty.getAttribute('body'), '');
});

test('modern lifelines, executable-span references and message occurrences preserve exact roles', () => {
  const result = exportXmi(pickupInteraction());
  assert.deepEqual(result.serialization, { xmiVersion: '2.1', umlVersion: '2.4.1' });
  assert.deepEqual([result.participantCount, result.messageCount, result.occurrenceCount,
    result.fragmentCount, result.executionCount], [2, 3, 8, 1, 1]);
  const doc = parse(result.xml);
  assert.equal(doc.documentElement.namespaceURI, sequenceXmiUmlNamespace);
  const [first, nested, last] = typed(doc, 'Message');
  assert.equal(first.getAttribute('sendEvent'), occurrence('events.0', 'send'));
  assert.equal(first.getAttribute('receiveEvent'), occurrence('events.0', 'receive'));
  assert.equal(nested.getAttribute('sendEvent'), occurrence('events.2.operands.0.events.0', 'send'));
  assert.equal(last.getAttribute('messageSort'), 'reply');
  const execution = typed(doc, 'BehaviorExecutionSpecification')[0];
  assert.equal(execution.getAttribute('start'), occurrence('events.1', 'start'));
  assert.equal(execution.getAttribute('finish'), occurrence('events.4', 'finish'));
  assert.equal(typed(doc, 'OpaqueExpression')[0].textContent.trim(), 'ticket < expiration');
  resolvedModern(doc);
});

test('legacy Collaboration references participants and actions while flattening fragment structure', () => {
  const result = exportXmi(pickupInteraction(), { dialect: 'argo' });
  assert.deepEqual(result.serialization, { xmiVersion: '1.2', umlVersion: '1.4' });
  assert.equal(result.messageCount, 3);
  assert.equal(result.occurrenceCount, 0);
  assert.equal(result.executionCount, 0);
  const doc = parse(result.xml);
  const lookup = name => Array.from(doc.getElementsByTagNameNS(legacyXmiUmlNamespace, name));
  assert.equal(lookup('Collaboration').length, 1);
  const defs = Array.from(doc.getElementsByTagName('*')).map(element => element.getAttribute('xmi.id')).filter(Boolean);
  assert.equal(defs.length, new Set(defs).size);
  for (const element of Array.from(doc.getElementsByTagName('*')).filter(row => row.hasAttribute('xmi.idref')))
    assert.ok(defs.includes(element.getAttribute('xmi.idref')));
  assert.equal(lookup('Message.predecessor').length, 0);
  assert.equal(lookup('SendAction').filter(row => row.hasAttribute('xmi.id')).length, 3);
  assert.ok(result.diagnostics.some(row => row.code === 'xmi-sequence-legacy-structure'));

  const ordered = conversation().message('A', 'B', 'one').message('B', 'A', 'two');
  const orderDoc = parse(exportXmi(ordered, { dialect: 'argo' }).xml);
  const previous = orderDoc.getElementsByTagNameNS(legacyXmiUmlNamespace, 'Message.predecessor').item(0).firstChild.nextSibling;
  assert.equal(previous.getAttribute('xmi.idref'), xmiIdentity('event', 'events.0'));
});

test('found and view boundary messages only define their known occurrences', () => {
  const built = conversation()
    .message({ kind: 'found', side: 'left' }, 'A', 'arrive')
    .message('B', { kind: 'boundary', side: 'right' }, 'leave');
  const result = exportXmi(built);
  const doc = parse(result.xml);
  const [incoming, outgoing] = typed(doc, 'Message');
  assert.equal(incoming.hasAttribute('sendEvent'), false);
  assert.equal(outgoing.hasAttribute('receiveEvent'), false);
  assert.equal(result.occurrenceCount, 2);
  assert.equal(typed(doc, 'Gate').length, 0);
  assert.ok(result.diagnostics.some(row => row.code === 'xmi-boundary-projection' && row.path === 'events.1.to'));
  resolvedModern(doc);
});

test('rendered anchors and Interaction references remain passive in a drawing carrier', () => {
  const built = conversation().message('A', 'B', 'track', { receiveAt: 'received' })
    .space(0, { point: 'received' }).reference(['A', 'B'], 'Follow up');
  const result = exportXmi(built);
  assert.equal(result.messageCount, 1);
  assert.equal(result.occurrenceCount, 2);
  assert.equal(typed(parse(result.xml), 'InteractionUse').length, 0);
  assert.ok(result.diagnostics.some(row => row.code === 'xmi-receive-point-view' && row.path === 'events.0.receiveAt'));
  assert.ok(result.diagnostics.some(row => row.code === 'xmi-interaction-reference' && row.path === 'events.2'));
});

test('view-only content and incomplete executions remain in the annotation', () => {
  const built = conversation().activate('A').fragment('opt',
    [{ build: branch => branch.message('A', 'B', 'presentation note') }], { viewOnly: true });
  const result = exportXmi(built);
  const doc = parse(result.xml);
  const annotation = doc.getElementsByTagNameNS(inkstickXmiNamespace, 'annotations').item(0);
  assert.equal(JSON.parse(annotation.getAttribute('model')).events[1].viewOnly, true);
  assert.deepEqual([result.messageCount, result.fragmentCount, result.executionCount], [0, 0, 0]);
  assert.ok(result.diagnostics.some(row => row.code === 'xmi-execution-scope'));
  assert.ok(result.diagnostics.some(row => row.code === 'xmi-fragment-view-only'));
});

test('deletion can close an execution at the receive occurrence', () => {
  const built = conversation().activate('B').message('A', 'B', 'remove', { kind: 'destroy' });
  const result = exportXmi(built);
  const doc = parse(result.xml);
  const destroyed = typed(doc, 'DestructionOccurrenceSpecification')[0];
  assert.equal(modernId(destroyed), occurrence('events.1', 'receive'));
  assert.equal(typed(doc, 'BehaviorExecutionSpecification')[0].getAttribute('finish'), modernId(destroyed));
  assert.equal(typed(doc, 'Message')[0].getAttribute('messageSort'), 'deleteMessage');
  resolvedModern(doc);
});

test('compact Sequence retains source and refuses forbidden XML caption characters with an origin', () => {
  const source = 'uml 1.5\nA -> B: reserve';
  const result = exportXmi(source, { metadata: true, dialect: 'script' });
  const doc = parse(result.xml);
  assert.equal(doc.getElementsByTagNameNS(inkstickXmiNamespace, 'metadata').item(0).getAttribute('source'), source);
  assert.equal(result.model.umlVersion, '1.5');
  assert.throws(() => exportXmi('A -> B: forbidden\u0001text'), error => {
    assert.ok(error instanceof DiagramError);
    const [diagnostic] = error.diagnostics;
    assert.equal(diagnostic.code, 'xmi-xml-character');
    assert.equal(diagnostic.location.line, 1);
    return true;
  });
});
