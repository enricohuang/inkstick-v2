import assert from 'node:assert/strict';
import test from 'node:test';
import { parseModel, validate } from '@inkstick/core';

const sequence = {
  version: 1, type: 'sequence', participants: [{ id: 'A' }, { id: 'B' }, { id: 'C' }], events: [],
};
const box = (participants, label, style) => ({ participants, label, style });
const issues = input => validate(input).diagnostics.map(({ code, path }) => [code, path]);

test('canonical Sequence boxes retain label, member order and nested or equal membership', () => {
  const groups = [box(['B'], 'Locker'), box(['C', 'B', 'A'], '', { background: 'palegreen' }),
    box(['B', 'C', 'A'], 'Service')];
  const model = parseModel({ ...sequence, boxes: groups });
  assert.deepEqual(model.boxes, groups);
  assert.deepEqual(model.participants.map(({ id }) => id), ['A', 'B', 'C']);
  assert.deepEqual(model.events, []);
});

test('canonical boxes locate unknown, repeated and partly overlapping scopes', () => {
  assert.deepEqual(issues({ ...sequence, boxes: [box(['A', 'Missing'])] }),
    [['unknown-participant', 'boxes.0.participants.1']]);
  assert.deepEqual(issues({ ...sequence, boxes: [box(['B', 'B'])] }),
    [['sequence-box-participants', 'boxes.0.participants']]);
  assert.deepEqual(issues({ ...sequence, boxes: [box(['A', 'B']), box(['B', 'C'])] }),
    [['sequence-box-overlap', 'boxes.1']]);
});

test('empty members are rejected while no boxes and disjoint scopes are valid', () => {
  assert.equal(validate({ ...sequence, boxes: [box([])] }).ok, false);
  assert.equal(validate({ ...sequence, boxes: [] }).ok, true);
  assert.equal(validate({ ...sequence, boxes: [box(['A']), box(['B', 'C'])] }).ok, true);
});
