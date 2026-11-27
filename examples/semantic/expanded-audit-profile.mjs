import { pathToFileURL } from 'node:url';
import { createNativeUmlProfile, nativeExpandedProfileLibraries, NativeProfileIndex } from '@inkstick/core';

const refs = (...names) => names.map(ref => ({ ref }));
export const auditResource = 'urn:example:expanded-audit-profile';
export const auditIdentity = ref => ({ resource: auditResource, ref });

export function expandedAuditModel() {
  const libraries = nativeExpandedProfileLibraries();
  const profile = structuredClone(createNativeUmlProfile({
    uri: auditResource, id: 'Audit', name: 'Audit', namespace: 'urn:example:expanded-audit',
    stereotypes: [{ id: 'Logged', name: 'Logged', extends: 'Class', tags: [
      { id: 'eventCount', name: 'eventCount', type: libraries.primitives.types.Integer, default: { integer: '0' } },
    ] }],
  }));
  const definition = profile.elements.find(element => element.id === 'Audit');
  const logged = profile.elements.find(element => element.id === 'Logged');
  const classBase = profile.elements.find(element => element.id === '@profile/Audit/Logged/base');
  classBase.properties.lowerValue = refs('OptionalClass');
  definition.properties.metaclassReference.push(...refs('ImportStateMachine'));
  definition.properties.packagedElement.push(...refs('MachineExtension', 'WorkflowLog'));
  logged.properties.isAbstract = [true];
  logged.properties.ownedAttribute.push(...refs('MachineBase'));
  profile.elements.push(
    { id: 'OptionalClass', metaclass: 'LiteralInteger', properties: { value: [{ integer: '0' }] } },
    { id: 'ImportStateMachine', metaclass: 'ElementImport', properties: { importedElement: [libraries.metaclasses.StateMachine] } },
    { id: 'MachineBase', metaclass: 'Property', properties: { name: ['base_StateMachine'], type: [libraries.metaclasses.StateMachine], lowerValue: refs('OptionalMachine'), association: refs('MachineExtension') } },
    { id: 'OptionalMachine', metaclass: 'LiteralInteger', properties: { value: [{ integer: '0' }] } },
    { id: 'MachineExtension', metaclass: 'Extension', properties: { memberEnd: refs('MachineBase', 'MachineEnd'), ownedEnd: refs('MachineEnd') } },
    { id: 'MachineEnd', metaclass: 'ExtensionEnd', properties: { name: ['extension_LoggedMachine'], type: refs('Logged'), aggregation: ['composite'] } },
    { id: 'WorkflowLog', metaclass: 'Stereotype', properties: { name: ['WorkflowLog'], generalization: refs('InheritsLog') } },
    { id: 'InheritsLog', metaclass: 'Generalization', properties: { general: refs('Logged') } },
  );
  return { format: 'inkstick.uml-model', version: 1, umlVersion: '2.5.1', resources: [profile, ...libraries.resources] };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const profiles = new NativeProfileIndex(expandedAuditModel(), { expandedProfiles: true });
  const stereotype = profiles.stereotypeInScope(auditIdentity('Audit'), 'WorkflowLog');
  console.log(`${stereotype.name} inherits ${stereotype.extensions.map(extension => extension.target).join(' and ')} candidate roles`);
}
