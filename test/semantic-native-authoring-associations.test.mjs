import assert from 'node:assert/strict';
import test from 'node:test';
import { buildNativeUmlWorkspace, renderNativeClassView, SemanticDataError, SemanticWorkspaceBindings } from '@inkstick/core';
import { lockerAssociationDeclarations } from '../examples/semantic/locker-association-authoring.mjs';

const build = (data = lockerAssociationDeclarations()) => buildNativeUmlWorkspace(data);
const alias = (result, name) => result.aliases.find(entry => entry.alias === 'Pickup::' + name).element;
const refusal = code => error => error instanceof SemanticDataError && error.diagnostics.some(item => item.code === code);
const association = (input, alias) => input.declarations[0].declarations.find(item => item.alias === alias);

test('authored AssociationClass ends retain actual owner, membership and qualified Property role', () => {
  const result = build();
  const native = new SemanticWorkspaceBindings(result.workspace);
  const ownerOf = id => native.ownership().ownerOf(id);
  const locker = alias(result, 'Reservation::locker');
  const courier = alias(result, 'Reservation::courier');
  assert.deepEqual(ownerOf(locker), alias(result, 'Reservation'));
  assert.deepEqual(ownerOf(courier), alias(result, 'Locker'));
  assert.deepEqual(ownerOf(alias(result, 'Reservation::locker::code')), locker);
  assert.deepEqual(native.relations().referenceSet(alias(result, 'Reservation'), 'memberEnd'), [locker, courier]);
});

test('binary and n-ary authoring selectors choose different occurrences of one native Class', () => {
  const result = build();
  const view = result.workspace.views.find(view => view.id === 'handoff');
  const binary = view.occurrences.find(item => item.element.ref === alias(result, 'Reservation').ref);
  const nary = view.occurrences.find(item => item.element.ref === alias(result, 'Handoff').ref);
  assert.notEqual(binary.associationEnds[0].occurrence, nary.associationEndBindings[0].occurrence);
  assert.equal(nary.associationEndBindings.length, 3);
  const binaryOccurrence = view.occurrences.find(item => item.id === binary.associationEnds[0].occurrence);
  const naryOccurrence = view.occurrences.find(item => item.id === nary.associationEndBindings[0].occurrence);
  assert.deepEqual(binaryOccurrence.element, naryOccurrence.element);
  assert.deepEqual(binary.associationEnds[0].end, alias(result, 'Reservation::locker'));
});

test('classifier-owned end and non-binary AssociationClass refusals retain authored paths', () => {
  const wrong = lockerAssociationDeclarations();
  const reservation = association(wrong, 'Reservation');
  reservation.ends[1].navigable = false;
  assert.throws(() => build(wrong), refusal('native-authoring-navigation-owner'));
  reservation.ends[1].navigable = true;
  reservation.ends.push({ alias: 'extra', type: 'Depot' });
  assert.throws(() => build(wrong), refusal('native-authoring-associationclass-arity'));
});

test('authoring selectors reject the wrong view alias and conflicting selector carriers', () => {
  const bad = lockerAssociationDeclarations();
  const occurrence = bad.views[1].occurrences.at(-1);
  const [first, second] = occurrence.associationEndBindings;
  first.occurrence = 'unowned';
  assert.throws(() => build(bad), refusal('native-authoring-selector-occurrence'));
  occurrence.associationEnds = [first, second];
  assert.throws(() => build(bad), refusal('native-authoring-selector-conflict'));
});

test('both styles render the authored n-ary relationship, AssociationClass and qualifier', async () => {
  const { workspace } = build();
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { projection, image } = await renderNativeClassView(workspace, 'handoff', {
      renderer, showAssociations: true, showNaryAssociations: true, showAssociationClasses: true,
      showAssociationQualifiers: true, showMemberValues: true,
    });
    assert.ok(projection.diagram.nodes.some(node => node.kind === 'association-class'));
    assert.ok(projection.diagram.nodes.some(node => node.kind === 'association'));
    assert.match(image.svg, /code/);
    assert.match(image.svg, /Reservation/);
  }
});
