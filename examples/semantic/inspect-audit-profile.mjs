import { createNativeUmlProfile, nativeProfileLibraries, NativeProfileIndex } from '@inkstick/core';

const libraries = nativeProfileLibraries();
const resource = createNativeUmlProfile({
  uri: 'urn:example:audit-definition', id: 'Audit', name: 'Audit', namespace: 'urn:example:audit-namespace',
  stereotypes: [{ id: 'Logged', name: 'Logged', extends: 'Class' }],
});
const profiles = new NativeProfileIndex({ format: 'inkstick.uml-model', version: 1, umlVersion: '2.5.1', resources: [resource, ...libraries.resources] });
const definition = profiles.profile({ ref: 'Audit', resource: resource.uri });
const logged = profiles.stereotypeInScope(definition.identity, 'Logged');
console.log(`${definition.name}::${logged.name} extends ${logged.target}`);
