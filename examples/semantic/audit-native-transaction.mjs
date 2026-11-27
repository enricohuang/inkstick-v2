import { NativeOwnershipRepository } from '@inkstick/core';
import { auditIdentity } from './expanded-audit-profile.mjs';
import { auditedIdentity, auditedResource, auditInstance, taggedAuditModel } from './audit-tag-values.mjs';

const native = new NativeOwnershipRepository(taggedAuditModel());
const transaction = native.beginTransaction();
transaction.setTaggedValues(auditInstance, auditIdentity('eventCount'), [{ integer: '5' }]);
transaction.applyStereotype({
  id: 'CustomerLog', resource: auditedResource, profile: auditIdentity('Audit'),
  stereotype: auditIdentity('WorkflowLog'), base: auditedIdentity('Customer'),
});
transaction.commit();
console.log(`Revision ${native.revision} has ${native.snapshot().profileData.instances.length} audit instances`);
