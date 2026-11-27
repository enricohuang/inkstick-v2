import { pathToFileURL } from 'node:url';
import {
  nativePrimitiveTypesLibrary, projectNativeClassView, renderNativeClassView, serializeUmlWorkspaceJson,
} from '@inkstick/core';

const uri = 'urn:example:parcel-defaults';
const refs = (...ids) => ids.map(ref => ({ ref }));
const element = (id, metaclass, properties) => ({ id, metaclass, properties });

export function parcelDefaultsWorkspace() {
  const primitives = nativePrimitiveTypesLibrary('2.5.1');
  const { Integer, Boolean, String, Real, UnlimitedNatural } = primitives.types;
  const elements = [
    element('Shipping', 'Package', { packagedElement: refs('Parcel', 'ExpressParcel') }),
    element('Parcel', 'Class', {
      name: ['Parcel'],
      ownedAttribute: refs('description', 'fragile', 'coverage', 'retryLimit', 'instructions'),
      ownedOperation: refs('route'),
    }),
    element('ExpressParcel', 'Class', { name: ['Express parcel'], generalization: refs('expressGeneral') }),
    element('expressGeneral', 'Generalization', { general: refs('Parcel') }),
    element('description', 'Property', { name: ['description'], type: [String], defaultValue: refs('note') }),
    element('fragile', 'Property', { name: ['fragile'], type: [Boolean], defaultValue: refs('notFragile') }),
    element('coverage', 'Property', { name: ['coverage'], type: [Real], defaultValue: refs('coverageAmount') }),
    element('retryLimit', 'Property', { name: ['retry limit'], type: [UnlimitedNatural], defaultValue: refs('unlimited') }),
    element('instructions', 'Property', { name: ['instructions'], lowerValue: refs('zero'), defaultValue: refs('noInstructions') }),
    element('note', 'LiteralString', { value: ['Keep "upright"\nif wet'], type: [String] }),
    element('notFragile', 'LiteralBoolean', { type: [Boolean] }),
    element('coverageAmount', 'LiteralReal', { value: [{ real: '12.5' }], type: [Real] }),
    element('unlimited', 'LiteralUnlimitedNatural', { value: [{ unlimited: '*' }], type: [UnlimitedNatural] }),
    element('noInstructions', 'LiteralNull', {}),
    element('zero', 'LiteralInteger', { value: [{ integer: '0' }] }),
    element('route', 'Operation', {
      name: ['route'], isQuery: [true], isStatic: [true], ownedParameter: refs('attempts', 'accepted', 'label', 'handling', 'result'),
    }),
    element('attempts', 'Parameter', { name: ['attempts'], type: [Integer], defaultValue: refs('maxAttempts'), isStream: [true] }),
    element('accepted', 'Parameter', { name: ['accepted'], direction: ['out'], type: [Boolean], isException: [true] }),
    element('label', 'Parameter', { name: ['label'], direction: ['inout'], type: [String], isStream: [false] }),
    element('handling', 'Parameter', { name: ['handling'], type: refs('Parcel'), effect: ['read'] }),
    element('result', 'Parameter', { direction: ['return'], type: [String] }),
    element('maxAttempts', 'LiteralInteger', { type: [Integer], value: [{ integer: '2' }] }),
  ];
  return {
    format: 'inkstick.uml-workspace', version: 1,
    model: {
      format: 'inkstick.uml-model', version: 1, umlVersion: '2.5.1',
      resources: [{ uri, elements }, primitives.resource],
    },
    views: [{
      id: 'parcel-defaults', kind: 'class', title: 'Parcel routing defaults',
      occurrences: ['Parcel', 'ExpressParcel', 'expressGeneral'].map(id => ({ id, element: { resource: uri, ref: id } })),
    }],
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const workspace = parcelDefaultsWorkspace();
  const options = { showMemberValues: true, showInheritedMembers: true, showOperations: true };
  if (process.argv.includes('--workspace')) {
    process.stdout.write(serializeUmlWorkspaceJson(workspace));
  } else if (process.argv.includes('--svg')) {
    const { image } = await renderNativeClassView(workspace, 'parcel-defaults', options);
    process.stdout.write(image.svg);
  } else {
    const view = projectNativeClassView(workspace, 'parcel-defaults', options);
    console.log(view.diagram.nodes[0].operations[0].display);
  }
}
