import assert from 'node:assert/strict';
import test from 'node:test';
import { DOMParser, XMLSerializer } from '@xmldom/xmldom';
import {
  exportNativeXmi, importNativeXmi, nativeXmiProfile, projectNativeSequenceView, projectNativeTimingView,
} from '@inkstick/core';
import { interaction, lockerSequenceWorkspace } from '../examples/semantic/locker-sequence-view.mjs';
import { lockerTimingViewWorkspace } from '../examples/semantic/locker-timing-view.mjs';

const xmi = 'http://www.omg.org/spec/XMI/20131001';
const uml = 'http://www.omg.org/spec/UML/20161101';
const children = (node, tag) => [...Array.from(node.childNodes)].filter(child =>
  child.nodeType === 1 && (tag === undefined || child.localName === tag));
const id = node => node.getAttributeNS(xmi, 'id');
const refs = (node, role) => children(node, role).map(child => child.getAttributeNS(xmi, 'idref'));

function barePrimary(workspace) {
  const bundle = exportNativeXmi(workspace.model, { profile: nativeXmiProfile });
  assert.equal(bundle.resources.length, 1);
  const [source] = bundle.resources;
  const root = new DOMParser().parseFromString(source.xml, 'application/xml').documentElement;
  assert.equal(root.namespaceURI, xmi);
  const packages = children(root, 'Package').filter(node => node.namespaceURI === uml);
  assert.equal(packages.length, 1);
  const nativePackage = packages[0];
  const nodes = new Map([nativePackage, ...Array.from(nativePackage.getElementsByTagName('*'))]
    .filter(id).map(node => [id(node), node]));
  for (const extension of children(root, 'Extension').filter(node => node.namespaceURI === xmi)) {
    root.removeChild(extension);
  }
  const resources = [{ ...source, xml: new XMLSerializer().serializeToString(root.ownerDocument) }];
  return {
    node: identity => {
      const node = nodes.get(identity);
      assert.ok(node, identity);
      return node;
    },
    restore: () => ({ ...workspace, model: importNativeXmi({ profile: bundle.profile, resources }).model }),
  };
}

test('bare Sequence primary XML records native scope, ends, guard and Execution identities', () => {
  const workspace = lockerSequenceWorkspace();
  const { node, restore } = barePrimary(workspace);
  assert.deepEqual(children(node('Pickup'), 'fragment').map(id),
    ['requestSend', 'requestReceive', 'Verify', 'Confirm', 'auditSend', 'sensorReceive', 'Help']);
  assert.deepEqual(children(node('ConfirmOperand'), 'fragment').map(id), ['replySend', 'replyReceive']);
  assert.equal(id(node('ConfirmOperand').parentNode), 'Confirm');
  assert.equal(id(node('BeforeExpiry').parentNode), 'Guard');
  assert.equal(children(node('BeforeExpiry'), 'body')[0].textContent, 'ticket < expiry');
  assert.deepEqual(refs(node('Verify'), 'start'), ['requestReceive']);
  assert.deepEqual(refs(node('Verify'), 'finish'), ['replySend']);
  assert.deepEqual(refs(node('reply'), 'sendEvent'), ['replySend']);
  assert.deepEqual(refs(node('reply'), 'receiveEvent'), ['replyReceive']);
  assert.deepEqual(refs(node('audit'), 'receiveEvent'), []);
  assert.deepEqual(refs(node('sensor'), 'sendEvent'), []);
  const after = projectNativeSequenceView(restore(), 'pickup', { interaction });
  const before = projectNativeSequenceView(workspace, 'pickup', { interaction });
  assert.deepEqual(after.diagram, before.diagram);
  assert.deepEqual(after.executions, before.executions);
});

test('bare Timing primary XML records exact durations, observations and their native event roles', () => {
  const workspace = lockerTimingViewWorkspace();
  const { node, restore } = barePrimary(workspace);
  assert.equal(id(node('CodeCondition').parentNode), 'CodeChecked');
  assert.deepEqual(refs(node('CodeChecked'), 'covered'), ['Door']);
  assert.deepEqual(refs(node('Elapsed'), 'event'), ['requestSend', 'requestReceive']);
  assert.deepEqual(children(node('Elapsed'), 'firstEvent').map(value => value.textContent).sort(), ['false', 'true']);
  assert.deepEqual(refs(node('Sent'), 'event'), ['requestSend']);
  assert.deepEqual(refs(node('ResponseWindow'), 'constrainedElement'), ['requestSend', 'requestReceive']);
  assert.equal(id(node('ResponseInterval').parentNode), 'ResponseWindow');
  assert.deepEqual(refs(node('ResponseInterval'), 'min'), ['Minimum']);
  assert.deepEqual(refs(node('ResponseInterval'), 'max'), ['Maximum']);
  assert.equal(node('MinimumValue').getAttribute('value'), '0.125');
  assert.equal(node('MaximumValue').getAttribute('value'), '2.50e1');
  const after = projectNativeTimingView(restore(), 'pickup-timing', { interaction });
  assert.equal(after.constraints[0].displayValue.text, '25e-1');
  assert.equal(after.samples[2].at.text, '9007199254740997.125');
});
