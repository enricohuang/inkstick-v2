import { pathToFileURL } from 'node:url';
import { editNativeProfiles } from '@inkstick/core';
import { auditIdentity } from './expanded-audit-profile.mjs';
import { auditedIdentity, auditInstance, taggedAuditModel } from './audit-tag-values.mjs';
import { dispatchLogSpec } from './apply-audit-profile.mjs';

export function auditEditRequest() {
  return {
    format: 'inkstick.profile-edit', version: 1, model: taggedAuditModel(),
    edits: [
      { op: 'set-tag', instance: auditInstance, property: auditIdentity('eventCount'), values: [{ integer: '12' }] },
      { ...dispatchLogSpec(), op: 'apply-stereotype', id: 'CustomerLog', base: auditedIdentity('Customer'), baseProperties: undefined },
    ],
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const request = auditEditRequest();
  const value = process.argv.includes('--request') ? request : editNativeProfiles(request);
  console.log(JSON.stringify(value, null, 2));
}
