import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildNativeUmlWorkspace, projectNativeTimingView, reconcileNativeUmlWorkspace, renderNativeClassView,
  SemanticDataError, SemanticWorkspaceBindings, serializeUmlWorkspaceJson,
} from '@inkstick/core';
import { lockerReconciliation, lockerReconciliationDeclarations } from '../examples/semantic/locker-reconciliation.mjs';
import { lockerProfileApplicationDeclarations } from '../examples/semantic/locker-profile-application-authoring.mjs';
import { parcelTimingDeclarations } from '../examples/semantic/parcel-timing-authoring.mjs';

const element = (result, alias) => result.aliases.find(row => row.alias === alias).element;
const conflict = path => error => error instanceof SemanticDataError &&
  error.diagnostics.some(item => item.category === 'edit-conflict' && item.path === path);

test('a renamed parent keeps its qualified member and generated backing identities', () => {
  const { base, result } = lockerReconciliation();
  const before = new SemanticWorkspaceBindings(base.workspace).relations();
  const after = new SemanticWorkspaceBindings(result.workspace).relations();
  assert.deepEqual(element(result, 'CollectionBox'), element(base, 'Locker'));
  const member = element(result, 'CollectionBox::limit');
  assert.deepEqual(member, element(base, 'Locker::limit'));
  for (const role of ['lowerValue', 'upperValue', 'defaultValue'])
    assert.deepEqual(after.referenceSet(member, role), before.referenceSet(member, role));
  assert.deepEqual(after.referenceSet(element(result, 'Ticket::locker'), 'type'), [element(base, 'Locker')]);
  assert.deepEqual(result.reconciliation.created, []);
});

test('explicit deletion and retained views are atomic', async () => {
  const { before, after, decisions } = lockerReconciliationDeclarations();
  const base = buildNativeUmlWorkspace(before);
  const snapshot = serializeUmlWorkspaceJson(base.workspace);
  assert.throws(() => reconcileNativeUmlWorkspace(after, base, { ...decisions, remove: [] }), conflict('/options/remove'));
  assert.equal(serializeUmlWorkspaceJson(base.workspace), snapshot);
  const result = reconcileNativeUmlWorkspace(after, base, decisions);
  assert.deepEqual(result.reconciliation.removed, [element(base, 'Prototype')]);
  assert.deepEqual(result.reconciliation.retainedViews, ['operations']);
  assert.deepEqual(result.workspace.views[1], base.workspace.views[1]);
  assert.equal(Object.isFrozen(result.workspace), true);
  const { image } = await renderNativeClassView(result.workspace, 'usage', { showMemberValues: true });
  assert.match(image.svg, /Collection box/);
  assert.match(image.svg, /24/);
});

test('ambiguous identity choices and stale alias metadata are refused', () => {
  const { before, after, decisions } = lockerReconciliationDeclarations();
  const base = buildNativeUmlWorkspace(before);
  const repeated = { ...decisions, bindings: [...decisions.bindings, ...decisions.bindings] };
  assert.throws(() => reconcileNativeUmlWorkspace(after, base, repeated), conflict('/options/bindings/1'));
  const stale = structuredClone(base);
  stale.aliases.find(row => row.alias === 'Locker').metaclass = 'Interface';
  assert.throws(() => reconcileNativeUmlWorkspace(after, stale, decisions), conflict('/existing/aliases'));
});

test('a renamed imported stereotype instance retains its carrier identity and qualified base role', () => {
  const input = lockerProfileApplicationDeclarations();
  const base = buildNativeUmlWorkspace(input);
  input.resources[0].declarations.at(-1).instances[0].alias = 'reviewBooking';
  const result = reconcileNativeUmlWorkspace(input, base, {
    instanceBindings: [{ alias: 'ApplyAudit::reviewBooking', previous: 'ApplyAudit::auditBooking' }],
  });
  assert.equal(result.stereotypeApplications[0].alias, 'ApplyAudit::reviewBooking');
  assert.deepEqual(result.stereotypeApplications[0].instance, base.stereotypeApplications[0].instance);
  assert.deepEqual(result.workspace.model.profileData, base.workspace.model.profileData);
});

test('a renamed Timing constraint preserves the native interval and selected presentation identity', () => {
  const input = parcelTimingDeclarations();
  const base = buildNativeUmlWorkspace(input);
  const constraint = input.declarations.find(row => row.alias === 'receiptWindow');
  constraint.alias = 'receiptLimit';
  const [view] = input.views;
  view.occurrences.find(row => row.element === 'receiptWindow').element = 'receiptLimit';
  view.timingView.constraints[0].element = 'receiptLimit';
  const result = reconcileNativeUmlWorkspace(input, base, {
    bindings: [{ alias: 'receiptLimit', previous: 'receiptWindow' }],
  });
  const rendered = projectNativeTimingView(result.workspace, 'intake-time', { interaction: element(result, 'Intake') });
  assert.deepEqual(rendered.constraints[0].element, element(base, 'receiptWindow'));
  assert.deepEqual(rendered.constraints[0].native.interval, element(base, 'receiptWindow::closed'));
});

test('reconciliation applies a bounded passive options input before touching the base', () => {
  const { before, after, decisions } = lockerReconciliationDeclarations();
  const base = buildNativeUmlWorkspace(before);
  let invoked = false;
  const badOptions = { ...decisions, get maxAuthoringSteps() { invoked = true; return 1; } };
  assert.throws(() => reconcileNativeUmlWorkspace(after, base, badOptions), error => error instanceof SemanticDataError &&
    error.diagnostics[0].code === 'native-authoring-reconciliation-options');
  assert.equal(invoked, false);
  assert.throws(() => reconcileNativeUmlWorkspace(after, base, { ...decisions, maxAuthoringSteps: 5 }),
    error => error instanceof SemanticDataError && error.diagnostics[0].code === 'native-authoring-budget');
});
