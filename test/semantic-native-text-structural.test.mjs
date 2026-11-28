import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildNativeUmlWorkspace, compileNativeUmlText, renderNativeClassView,
  SemanticDataError, SemanticWorkspaceBindings,
} from '@inkstick/core';
import { lockerClassSource, lockerClassTextOptions } from '../examples/semantic/locker-native-text.mjs';

const compile = (source = lockerClassSource, options = {}) => compileNativeUmlText(source, { ...lockerClassTextOptions, ...options });
const wrapped = body => '@startuml\n' + body + '\n@enduml\n';
const identity = (result, alias) => result.aliases.find(row => row.alias === 'Pickup::' + alias).element;
const diagnostic = (category, code) => error => error instanceof SemanticDataError &&
  error.diagnostics.some(item => item.category === category && item.code === code && item.source?.line);

test('compact Class text and typed declarations produce the same native model', () => {
  const textual = compile();
  const typed = buildNativeUmlWorkspace({
    umlVersion: '2.5.1', resource: lockerClassTextOptions.resource, primitiveTypes: true,
    declarations: [{
      kind: 'package', alias: 'Pickup', name: 'Parcel service', declarations: [
        { kind: 'interface', alias: 'Port', name: 'Pickup port' },
        { kind: 'class', alias: 'Locker', name: 'Parcel locker',
          attributes: [{ alias: 'capacity', name: 'capacity', visibility: 'private', type: 'Integer', lower: '0',
            upper: '1', default: { kind: 'Integer', type: 'Integer', value: '24' } }],
          operations: [{ alias: 'allocate', name: 'allocate', visibility: 'public', parameters: [
            { alias: 'amount', name: 'amount', direction: 'in', type: 'Integer' },
            { alias: 'result', name: 'result', direction: 'return', type: 'Boolean' },
          ] }],
        },
        { kind: 'class', alias: 'Ticket', name: 'Parcel ticket' },
        { kind: 'interface-realization', alias: 'Implements', implementing: 'Locker', contract: 'Port' },
        { kind: 'association', alias: 'Issues', name: 'issues', ends: [
          { alias: 'end0', name: 'locker', lower: '1', upper: '1', type: 'Locker' },
          { alias: 'end1', name: 'tickets', lower: '0', upper: '*', type: 'Ticket' },
        ] },
      ],
    }],
  });
  assert.deepEqual(textual.workspace.model, typed.workspace.model);
});

test('native Class text spans point to physical locations even with CRLF', () => {
  const result = compile(lockerClassSource.replaceAll('\n', '\r\n'));
  const attribute = result.aliases.find(row => row.alias === 'Pickup::Locker::capacity');
  assert.deepEqual([attribute.source.name, attribute.source.line, attribute.source.column], ['locker-native-class.puml', 6, 5]);
  const relation = result.aliases.find(row => row.alias === 'Pickup::Issues');
  assert.equal(relation.source.line, 11);
  assert.ok(relation.source.endOffset > relation.source.offset);
});

test('semantic relationship direction and quoted ends remain explicit', () => {
  const result = compile();
  const relations = new SemanticWorkspaceBindings(result.workspace).relations();
  assert.deepEqual(relations.referenceSet(identity(result, 'Implements'), 'implementingClassifier'),
    [identity(result, 'Locker')]);
  assert.deepEqual(relations.referenceSet(identity(result, 'Implements'), 'contract'), [identity(result, 'Port')]);
  assert.deepEqual(relations.referenceSet(identity(result, 'Issues::end0'), 'type'), [identity(result, 'Locker')]);
  assert.deepEqual(relations.referenceSet(identity(result, 'Issues::end1'), 'type'), [identity(result, 'Ticket')]);
});

test('the structural reader distinguishes a missing identity, unsupported syntax and an implicit collision', () => {
  assert.throws(() => compile(wrapped('class "Pickup locker"')), diagnostic('malformed-transport', 'native-text-explicit-alias'));
  assert.throws(() => compile(wrapped('skinparam handwritten true')), diagnostic('unsupported-capability', 'native-text-construct'));
  assert.throws(() => compile(wrapped('class A as A\nclass B as B\nA -- B\nA -- B')),
    diagnostic('invalid-model', 'native-text-relation-alias'));
});

test('compiled native Class text renders through the existing projection', async () => {
  const { workspace } = compile();
  for (const renderer of ['inkstick', 'excalidraw']) {
    const { image } = await renderNativeClassView(workspace, 'lockers', {
      renderer, showAssociations: true, showInterfaces: true, showOperations: true, showMemberValues: true,
    });
    assert.match(image.svg, /Parcel locker/);
    assert.match(image.svg, /24/);
    assert.match(image.svg, /tickets/);
  }
});
