import { createNativeUmlProfile, nativeProfileLibraries, NativeReferenceRelations, parseUmlModelJson } from '@inkstick/core';

const libraries = nativeProfileLibraries();
const profile = createNativeUmlProfile({
  uri: 'urn:example:audit-profile', id: 'Audit', name: 'Audit', namespace: 'urn:example:audit',
  stereotypes: [{ id: 'Audited', name: 'Audited', extends: 'Class', tags: [
    { id: 'level', name: 'level', type: libraries.primitives.types.Integer, default: { integer: '1' } },
  ] }],
});
const model = parseUmlModelJson({ format: 'inkstick.uml-model', version: 1, umlVersion: '2.5.1', resources: [profile, ...libraries.resources] });
const relations = new NativeReferenceRelations(model);
const stereotype = { resource: profile.uri, ref: 'Audited' };
const base = relations.referenceSet(stereotype, 'ownedAttribute')[0];
console.log(`${stereotype.ref} extends ${relations.referenceSet(base, 'type')[0].ref}`);
