import { pathToFileURL } from 'node:url';
import { applyNativeUmlProfile, applyNativeUmlStereotype, NativeProfileApplicationIndex } from '@inkstick/core';
import { auditIdentity } from './expanded-audit-profile.mjs';
import { auditedIdentity, auditedResource, taggedAuditModel } from './audit-tag-values.mjs';

export function applyAuditPackage() {
  const input = taggedAuditModel();
  const model = input.resources.at(-1);
  model.elements = model.elements.filter(element => element.id !== 'AuditOnWorkflows');
  delete model.elements.find(element => element.id === 'Workflows').properties.profileApplication;
  input.profileData = { version: 2, bindings: [], instances: [] };
  return applyNativeUmlProfile(input, { id: 'AuditOnWorkflows', package: auditedIdentity('Workflows'), profile: auditIdentity('Audit') });
}

export function dispatchLogSpec() {
  return {
    id: 'DispatchLog', resource: auditedResource, profile: auditIdentity('Audit'),
    stereotype: auditIdentity('WorkflowLog'), base: auditedIdentity('Dispatch'),
    baseProperties: [auditIdentity('MachineBase')],
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const model = applyNativeUmlStereotype(applyAuditPackage(), dispatchLogSpec());
  const applications = new NativeProfileApplicationIndex(model);
  applications.assertApplications();
  const [instance] = applications.instances();
  console.log(`${instance.instance.id} uses ${instance.instance.baseProperties[0].ref}`);
}
