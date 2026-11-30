import assert from 'node:assert/strict';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { diagram, exportXmi, legacyXmiUmlNamespace, modernXmiNamespace, xmiIdentity } from '@inkstick/core';
import { dispatchComments } from '../examples/graph-note-xmi.mjs';

const parse = xml => new DOMParser({ onError: (_level, error) => { throw new Error(error); } })
  .parseFromString(xml, 'application/xml');

test('structural Comments reference emitted nodes without changing relationship counts', () => {
  const input = dispatchComments().connect('Audit', 'Intake', 'annotation');
  for (const dialect of ['standard', 'star', 'argo', 'script']) {
    const result = exportXmi(input, { dialect });
    const doc = parse(result.xml);
    const comments = dialect === 'argo'
      ? [...Array.from(doc.getElementsByTagNameNS(legacyXmiUmlNamespace, 'Comment'))]
      : [...Array.from(doc.getElementsByTagName('ownedComment'))];
    const targets = dialect === 'argo' ? 'xmi.id' : 'xmi:id';
    const ids = [...Array.from(doc.getElementsByTagName('*'))].map(row => row.getAttribute(targets)).filter(Boolean);
    assert.equal(result.commentCount, 2);
    assert.equal(result.relationshipCount, 1);
    assert.equal(result.entityCount, 2);
    assert.equal(comments.length, 2);
    const first = comments.find(note => note.getAttribute(targets) === xmiIdentity('node', 'Audit'));
    const body = dialect === 'argo' ? first.getAttribute('body') : first.getElementsByTagName('body')[0].textContent;
    assert.equal(body, 'Retain one copy per dispatch.');
    const references = first.getAttribute('annotatedElement').split(' ');
    assert.deepEqual(references, ['Intake', 'Billing', 'Window'].map(id => xmiIdentity('node', id)));
    assert.ok(references.every(id => ids.includes(id)));
    if (dialect !== 'argo') assert.equal(first.getAttributeNS(modernXmiNamespace, 'type'), 'uml:Comment');
  }
});

test('Class and Object legacy carriers preserve Comments as separate identities', () => {
  for (const [type, kind] of [['class', 'class'], ['object', 'object']]) {
    const model = diagram(type).node(kind, 'Item', 'Reviewed item')
      .note('Review', 'Limit to 4 < 5').connect('Item', 'Review', 'annotation');
    const result = exportXmi(model, { dialect: 'argo' });
    const doc = parse(result.xml);
    const comments = doc.getElementsByTagNameNS(legacyXmiUmlNamespace, 'Comment');
    assert.equal(result.classifierCount, 1);
    assert.equal(result.relationshipCount, 0);
    assert.equal(comments.length, 1);
    assert.equal(comments[0].getAttribute('body'), 'Limit to 4 < 5');
  }
});
