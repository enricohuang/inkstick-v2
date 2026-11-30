import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { DOMParser } from '@xmldom/xmldom';
import { exportScxml, exportXmi, inkstickScxmlNamespace, scxmlNamespace, xmiIdentity } from '@inkstick/core';

const specimen = JSON.parse(await readFile(new URL('../examples/state-note-interchange.json', import.meta.url), 'utf8'));
const xml = value => new DOMParser({ onError: (_level, error) => { throw new Error(error); } })
  .parseFromString(value, 'application/xml');

test('State XMI emits distinct Comment and vertex identities in both carrier editions', () => {
  for (const dialect of ['star', 'argo']) {
    const result = exportXmi(specimen, { dialect });
    const doc = xml(result.xml);
    const notes = Array.from(doc.getElementsByTagName(dialect === 'star' ? 'ownedComment' : 'UML:Comment'));
    assert.equal(result.commentCount, 1);
    assert.equal(result.vertexCount, 3);
    assert.equal(result.transitionCount, 2);
    assert.equal(notes.length, 1);
    assert.equal(notes[0].getAttribute('body'), 'Keep a record for audit.');
    assert.equal(notes[0].getAttribute('annotatedElement'), xmiIdentity('node', 'Pending'));
  }
});

test('both SCXML profiles retain passive note content and the same executable topology', () => {
  const baseline = { ...specimen, nodes: specimen.nodes.slice(0, -1), edges: specimen.edges.slice(0, -1) };
  for (const profile of ['diagram', 'statechart']) {
    const output = exportScxml(specimen, { profile });
    const root = xml(output.xml).documentElement;
    const notes = JSON.parse(root.getAttributeNS(inkstickScxmlNamespace, 'notes'));
    const tethers = JSON.parse(root.getAttributeNS(inkstickScxmlNamespace, 'annotations'));
    assert.deepEqual(notes.map(node => node.id), ['Audit']);
    assert.deepEqual(tethers.map(edge => [edge.from, edge.to]), [['Pending', 'Audit']]);
    assert.equal(output.stateCount, exportScxml(baseline, { profile }).stateCount);
    assert.equal(output.transitionCount, exportScxml(baseline, { profile }).transitionCount);
    assert.ok(Array.from(root.getElementsByTagNameNS(scxmlNamespace, 'state')).every(node => node.getAttribute('id') !== 'Audit'));
  }
});
