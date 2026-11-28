import assert from 'node:assert/strict';
import test from 'node:test';
import { buildNativeUmlWorkspace, NativeProfileIndex, renderNativeClassView, SemanticDataError } from '@inkstick/core';
import {
  lockerProfileApplicationDeclarations, lockerProfileApplicationView,
} from '../examples/semantic/locker-profile-application-authoring.mjs';

const declarations = lockerProfileApplicationDeclarations;
const application = input => input.resources[0].declarations.at(-1);

test('authored stereotype instances pin the defining Profile of an imported Stereotype', () => {
  const { result: { workspace, stereotypeApplications, aliases } } = lockerProfileApplicationView();
  const { bindings, instances } = workspace.model.profileData;
  const definitions = new NativeProfileIndex(workspace.model, { expandedProfiles: true });
  const [binding] = bindings;
  const audit = definitions.profiles().find(row => row.name === 'Audit');
  assert.deepEqual(binding.profile, aliases.find(row => row.alias === 'Local').element);
  assert.equal(instances.length, 2);
  for (const [index, instance] of instances.entries()) {
    assert.deepEqual(instance.profile, audit.identity);
    assert.equal(instance.definitionHash, audit.definitionHash);
    assert.deepEqual(stereotypeApplications[index].instance, { resource: instance.resource, ref: instance.id });
    assert.equal(instance.baseProperties.length, 1);
  }
});

test('one stereotype instance cannot activate both compatible AssociationClass roles', () => {
  const input = declarations();
  const [booking, transfer] = application(input).instances;
  booking.baseProperties.push(transfer.baseProperties[0]);
  assert.throws(() => buildNativeUmlWorkspace(input), error => error instanceof SemanticDataError &&
    error.diagnostics.some(item => item.code === 'profile-base-properties-one-active' &&
      item.path === '/model/profileData/instances/0/baseProperties' &&
      item.hint.endsWith('/resources/0/declarations/5/instances/0')));
});

test('complete application validation checks every required Extension in scope', () => {
  const input = declarations();
  input.resources[1].declarations[0].stereotypes.push({
    alias: 'Mandatory', name: 'Mandatory', extensions: [
      { alias: 'ClassRole', target: 'Class', baseAlias: 'base', required: true },
    ],
  });
  assert.equal(buildNativeUmlWorkspace(input).stereotypeApplications.length, 2);
  assert.throws(() => buildNativeUmlWorkspace(input, { completeProfileApplications: true }),
    error => error instanceof SemanticDataError &&
      error.diagnostics.some(item => item.code === 'required-stereotype-application-missing'));
});

test('isStrict requests the explicit UML strict Profile filtering capability', () => {
  const input = declarations();
  application(input).isStrict = true;
  assert.throws(() => buildNativeUmlWorkspace(input), error => error instanceof SemanticDataError &&
    error.diagnostics[0].code === 'unsupported-strict-profile');
});

test('both renderers place the authored Class role on the box and the Association role on the path', async () => {
  const { result: { workspace, aliases }, options } = lockerProfileApplicationView();
  const elementFor = name => aliases.find(row => row.alias === name).element;
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { projection, image } = await renderNativeClassView(workspace, 'audited', { ...options, renderer });
    const booking = projection.profileApplications.find(row => row.base.ref === elementFor('Booking').ref);
    const transfer = projection.profileApplications.find(row => row.base.ref === elementFor('Transfer').ref);
    assert.equal(booking.memberKey, undefined);
    assert.equal(booking.tags[0].label, 'urgency = priority');
    assert.equal(transfer.memberKey, 'association-label');
    assert.ok(projection.diagram.edges.some(edge => edge.label === '«Tracked»\nParcel transfer'));
    assert.match(image.svg, /urgency = priority/);
  }
});
