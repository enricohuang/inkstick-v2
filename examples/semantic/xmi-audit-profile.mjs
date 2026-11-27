import { pathToFileURL } from 'node:url';
import {
  applyNativeUmlStereotype, exportNativeXmi, importNativeXmi, nativeXmiProfile, NativeProfileTagIndex, SemanticReferenceIndex,
} from '@inkstick/core';
import { applyAuditPackage, dispatchLogSpec } from './apply-audit-profile.mjs';
import { auditIdentity } from './expanded-audit-profile.mjs';
import { auditedIdentity } from './audit-tag-values.mjs';

export function auditXmiModel() {
  const dispatch = dispatchLogSpec();
  const withDispatch = applyNativeUmlStereotype(applyAuditPackage(), dispatch);
  return applyNativeUmlStereotype(withDispatch, {
    ...dispatch,
    id: 'CustomerLog',
    base: auditedIdentity('Customer'),
    baseProperties: [auditIdentity('@profile/Audit/Logged/base')],
    values: [{ property: auditIdentity('eventCount'), values: [{ integer: '9007199254740993' }] }],
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const bundle = exportNativeXmi(auditXmiModel(), { profile: nativeXmiProfile });
  if (process.argv.includes('--bundle')) {
    console.log(JSON.stringify(bundle, null, 2));
  } else {
    const { profile, resources } = bundle;
    const { model } = importNativeXmi({ profile, resources }, { expandedProfiles: true });
    const tags = new NativeProfileTagIndex(model);
    const references = new SemanticReferenceIndex(model);
    const nameOf = identity => references.resolve(identity).element.properties.name[0];
    const tag = tags.tags().find(({ property }) => nameOf(property) === 'eventCount');
    for (const instance of model.profileData.instances) {
      const [count] = tags.values({ resource: instance.resource, ref: instance.id }, tag.property);
      console.log(`${instance.id} targets ${instance.base.ref} through ${nameOf(instance.baseProperties[0])}. Event count ${count.effective[0].integer}.`);
    }
  }
}
