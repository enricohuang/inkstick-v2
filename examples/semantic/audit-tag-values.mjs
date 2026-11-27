import { pathToFileURL } from 'node:url';
import { NativeProfileIndex, NativeProfileTagIndex } from '@inkstick/core';
import { auditIdentity, expandedAuditModel } from './expanded-audit-profile.mjs';

export const auditedResource = 'urn:example:audited-workflows';
export const auditedIdentity = ref => ({ ref, resource: auditedResource });
export const auditInstance = auditedIdentity('LogRequested');

export function taggedAuditModel(values = [], definitions = expandedAuditModel()) {
  const profile = new NativeProfileIndex(definitions, { expandedProfiles: true }).profile(auditIdentity('Audit'));
  const application = auditedIdentity('AuditOnWorkflows');
  return {
    ...definitions,
    resources: [...definitions.resources, {
      uri: auditedResource,
      elements: [
        { id: 'Workflows', metaclass: 'Package', properties: { profileApplication: [application], packagedElement: [{ ref: 'Dispatch' }, { ref: 'Customer' }] } },
        { id: 'AuditOnWorkflows', metaclass: 'ProfileApplication', properties: { applyingPackage: [{ ref: 'Workflows' }], appliedProfile: [profile.identity], isStrict: [false] } },
        { id: 'Dispatch', metaclass: 'StateMachine', properties: { name: ['Dispatch'], region: [{ ref: 'DispatchStates' }] } },
        { id: 'DispatchStates', metaclass: 'Region', properties: {} },
        { id: 'Customer', metaclass: 'Class', properties: { name: ['Customer'] } },
      ],
    }],
    profileData: {
      version: 2,
      bindings: [{ application, profile: profile.identity, definitionHash: profile.definitionHash }],
      instances: [{ id: auditInstance.ref, resource: auditInstance.resource, profile: profile.identity,
        definitionHash: profile.definitionHash, stereotype: auditIdentity('WorkflowLog'), base: auditedIdentity('Dispatch'),
        baseProperties: [auditIdentity('MachineBase')], values }],
    },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const tags = new NativeProfileTagIndex(taggedAuditModel());
  const [count] = tags.values(auditInstance, auditIdentity('eventCount'));
  console.log(`Inherited eventCount default ${count.effective[0].integer}`);
}
