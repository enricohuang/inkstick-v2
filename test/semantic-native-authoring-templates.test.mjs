import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildNativeUmlWorkspace, NativeTemplateIndex, renderNativeClassView,
  SemanticDataError, SemanticWorkspaceBindings,
} from '@inkstick/core';
import { lockerTemplateDeclarations } from '../examples/semantic/locker-template-authoring.mjs';

function trayTemplate(input) {
  return input.declarations[0].declarations.find(item => item.alias === 'Tray').template;
}

test('authored template formals and their parametered elements have distinct identities', () => {
  const { aliases, workspace } = buildNativeUmlWorkspace(lockerTemplateDeclarations());
  const element = suffix => aliases.find(item => item.alias === 'Pickup::Tray::signature::' + suffix).element;
  const native = new SemanticWorkspaceBindings(workspace);
  const scalarFormal = element('N');
  const scalar = element('N::value');
  assert.notDeepEqual(scalarFormal, scalar);
  assert.deepEqual(native.ownership().ownerOf(scalar), scalarFormal);
  assert.deepEqual(native.relations().referenceSet(scalarFormal, 'ownedParameteredElement'), [scalar]);
  const [defaultValue] = native.relations().referenceSet(scalarFormal, 'ownedDefault');
  assert.deepEqual(native.relations().referenceSet(defaultValue, 'type'), native.relations().referenceSet(scalar, 'type'));
  const defaultRecord = workspace.model.resources[0].elements.find(record => record.id === defaultValue.ref);
  assert.deepEqual(defaultRecord.properties.value, [{ integer: '42' }]);
  assert.equal(new NativeTemplateIndex(workspace.model).inspect().status, 'pass-facet');
});

test('typed scalar template defaults receive native compatibility diagnostics', () => {
  const input = lockerTemplateDeclarations();
  trayTemplate(input).parameters[1].default = { kind: 'Boolean', type: 'Boolean', value: true };
  assert.throws(() => buildNativeUmlWorkspace(input), error =>
    error instanceof SemanticDataError && error.diagnostics.some(item =>
      item.code === 'TemplateParameter-must_be_compatible' &&
      item.hint.includes('/declarations/0/declarations/7/template/parameters/1')));
});

test('scalar template defaults require an explicit Type and unique qualified aliases', () => {
  const input = lockerTemplateDeclarations();
  const parameter = trayTemplate(input).parameters[1];
  delete parameter.default.type;
  assert.throws(() => buildNativeUmlWorkspace(input), error =>
    error instanceof SemanticDataError && error.diagnostics[0].code === 'native-authoring-shape');
  parameter.default.type = 'Integer';
  parameter.alias = 'T';
  assert.throws(() => buildNativeUmlWorkspace(input), error =>
    error instanceof SemanticDataError && error.diagnostics[0].code === 'native-authoring-duplicate-alias');
});

test('substitutions reference a formal identity', () => {
  const input = lockerTemplateDeclarations();
  const binding = input.declarations[0].declarations.find(item => item.kind === 'template-binding');
  binding.substitutions[0].formal += '::type';
  assert.throws(() => buildNativeUmlWorkspace(input), error =>
    error instanceof SemanticDataError && error.diagnostics[0].code === 'native-authoring-reference-kind' &&
    error.diagnostics[0].path.endsWith('/substitutions/0/formal'));
});

test('both Class renderers show authored template formals and the effective scalar default', async () => {
  const { workspace } = buildNativeUmlWorkspace(lockerTemplateDeclarations());
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { projection, image } = await renderNativeClassView(workspace, 'trays', { renderer, showTemplates: true });
    assert.deepEqual(projection.diagram.nodes.find(node => node.label === 'Pickup tray').templateParameters,
      ['T: Class = Parcel', 'capacity: Integer = 42']);
    assert.ok(projection.diagram.nodes.some(node => node.label.includes('capacity → 42')));
    assert.match(image.svg, /Pickup tray/);
    assert.match(image.svg, /42/);
  }
});
