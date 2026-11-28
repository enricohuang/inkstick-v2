import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildNativeUmlWorkspace, renderNativeClassView, SemanticDataError, SemanticWorkspaceBindings,
} from '@inkstick/core';
import { authoredResource, lockerAuthoringDeclarations } from '../examples/semantic/locker-authoring.mjs';

const build = (input = lockerAuthoringDeclarations(), options) => buildNativeUmlWorkspace(input, options);
const binding = (result, alias) => result.aliases.find(item => item.alias === alias);
const has = (code, path) => error => error instanceof SemanticDataError &&
  error.diagnostics.some(item => item.code === code && (path === undefined || item.path === path));

test('declarations lower to qualified native types, exact bounds and generated origins', () => {
  const input = lockerAuthoringDeclarations();
  const snapshot = structuredClone(input);
  const result = build(input);
  assert.deepEqual(input, snapshot);
  const bindings = new SemanticWorkspaceBindings(result.workspace);
  const capacity = binding(result, 'Pickup::Locker::capacity');
  const locker = binding(result, 'Pickup::Locker');
  const integer = binding(result, 'PrimitiveTypes::Integer');
  assert.deepEqual(bindings.ownership().ownerOf(capacity.element), locker.element);
  assert.deepEqual(bindings.relations().referenceSet(capacity.element, 'type'), [integer.element]);
  const source = result.origins.find(item => item.element.ref === capacity.element.ref);
  assert.equal(source.source.line, 8);
  const backing = result.origins.filter(item => item.element.ref.startsWith(capacity.element.ref + '_'));
  assert.deepEqual(backing.map(item => item.role), ['lower', 'upper', 'default']);
  assert.ok(result.workspace.model.resources[0].elements.some(item =>
    item.id === capacity.element.ref + '_default' && item.properties.value[0].integer === '40'));
  assert.ok(Object.isFrozen(result.aliases));
});

test('alias IDs retain identity across source labels and declaration reorder', () => {
  const input = lockerAuthoringDeclarations();
  const first = build(input);
  const packageRows = input.declarations[0].declarations;
  packageRows.find(item => item.alias === 'Locker').name = 'Locker pair';
  packageRows.reverse();
  const next = build(input);
  const ids = result => Object.fromEntries(result.aliases.map(item => [item.alias, item.element]));
  assert.deepEqual(ids(next), ids(first));
  assert.deepEqual(next.workspace.views, first.workspace.views);
});

test('explicit resource aliases resolve forward across independent output resources', () => {
  const types = 'urn:example:locker-authoring-types';
  const source = {
    umlVersion: '2.5.1',
    resources: [
      { resource: authoredResource, declarations: [{ kind: 'class', alias: 'Owner', attributes: [
        { alias: 'item', type: { resource: types, alias: 'Item' } },
      ] }, { kind: 'datatype', alias: 'Item' }] },
      { resource: types, declarations: [{ kind: 'class', alias: 'Item' }] },
    ],
  };
  const view = build(source);
  const member = binding(view, 'Owner::item').element;
  const record = view.workspace.model.resources[0].elements.find(item => item.id === member.ref);
  assert.deepEqual(record.properties.type, [{ resource: types, ref: view.aliases.find(item =>
    item.alias === 'Item' && item.element.resource === types).element.ref }]);
  source.resources[0].declarations[0].attributes[0].type = 'Item';
  assert.throws(() => build(source), has('native-authoring-ambiguous-reference'));
});

test('malformed and unresolved authoring inputs keep useful field and source locations', () => {
  const input = lockerAuthoringDeclarations();
  input.declarations[0].declarations[0].attributes[0].type = 'No declared type';
  assert.throws(() => build(input), error => has('native-authoring-unknown-reference',
    '/declarations/0/declarations/0/attributes/0/type')(error) && error.diagnostics[0].source.line === 8);
  const hidden = lockerAuthoringDeclarations();
  hidden.views[0].occurrences[0].parent = 'no parent';
  assert.throws(() => build(hidden), has('native-authoring-occurrence-parent', '/views/0/occurrences/0/parent'));
});

test('declared authoring data is passive and spends one inclusive work allowance', () => {
  const input = lockerAuthoringDeclarations();
  const report = build(input);
  assert.equal(build(input, { maxAuthoringSteps: report.work.usedAuthoringSteps }).work.usedAuthoringSteps,
    report.work.usedAuthoringSteps);
  assert.throws(() => build(input, { maxAuthoringSteps: report.work.usedAuthoringSteps - 1 }),
    has('native-authoring-budget'));
  let traps = 0;
  const proxy = new Proxy(input, { ownKeys() { traps++; return []; } });
  assert.throws(() => build(proxy), has('native-authoring-passive-data'));
  assert.equal(traps, 0);
});

test('authored native Class views render real members and bound defaults with both backends', async () => {
  const { workspace } = build();
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { projection, image } = await renderNativeClassView(workspace, 'lockers', {
      renderer, showOperations: true, showMemberValues: true, showInterfaces: true, showStructuralTypes: true,
    });
    assert.ok(projection.diagram.nodes.some(node => node.label === 'Parcel locker'));
    assert.match(image.svg, /capacity/);
    assert.match(image.svg, /allocate/);
    assert.match(image.svg, /40/);
  }
});
