import { pathToFileURL } from 'node:url';
import {
  applyNativeUmlProfile, applyNativeUmlStereotype, createNativeUmlProfile, nativeExpandedProfileLibraries,
  projectNativeClassView, renderNativeClassView, serializeUmlWorkspaceJson,
} from '@inkstick/core';
import { libraryAssociationWorkspace } from './library-association-view.mjs';
import { libraryRef } from './library-workspace.mjs';

const ref = id => ({ ref: id });
const profileUri = 'urn:example:loan-review';
const profileRef = id => ({ resource: profileUri, ref: id });

export function libraryLoanClassWorkspace() {
  const workspace = libraryAssociationWorkspace();
  const elements = workspace.model.resources[0].elements;
  const loan = elements.find(item => item.id === 'Borrowing');
  loan.metaclass = 'AssociationClass';
  Object.assign(loan.properties, {
    ownedAttribute: [ref('returned')],
    ownedOperation: [ref('checkDueDate')],
  });
  elements.push(
    { id: 'returned', metaclass: 'Property', properties: {
      name: ['returned'], defaultValue: [ref('notReturned')],
    } },
    { id: 'notReturned', metaclass: 'LiteralBoolean', properties: { value: [false] } },
    { id: 'checkDueDate', metaclass: 'Operation', properties: { name: ['checkDueDate'], isQuery: [true] } },
  );

  const libraries = nativeExpandedProfileLibraries();
  const profile = structuredClone(createNativeUmlProfile({
    uri: profileUri, id: 'Review', name: 'Review', namespace: 'urn:example:loan-review:v1',
    stereotypes: [
      { id: 'Auditable', name: 'Auditable', extends: 'Class' },
      { id: 'Retained', name: 'Retained', extends: 'Class' },
    ],
  }));
  const declaration = profile.elements.find(item => item.id === 'Review');
  const relationBase = profile.elements.find(item => item.id === '@profile/Review/Retained/base');
  relationBase.properties.name = ['base_Association'];
  relationBase.properties.type = [libraries.metaclasses.Association];
  declaration.properties.metaclassReference.push(ref('ImportAssociation'));
  profile.elements.push({
    id: 'ImportAssociation', metaclass: 'ElementImport',
    properties: { importedElement: [libraries.metaclasses.Association] },
  });
  workspace.model.resources.push(profile, ...libraries.resources);
  workspace.model.profileData = { version: 2, bindings: [], instances: [] };
  workspace.model = applyNativeUmlProfile(workspace.model, {
    id: 'reviewLibrary', package: libraryRef('Library'), profile: profileRef('Review'),
  });
  for (const stereotype of ['Auditable', 'Retained']) {
    workspace.model = applyNativeUmlStereotype(workspace.model, {
      id: 'loan' + stereotype, resource: libraryRef('Borrowing').resource,
      profile: profileRef('Review'), stereotype: profileRef(stereotype), base: libraryRef('Borrowing'),
    });
  }
  return workspace;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const workspace = libraryLoanClassWorkspace();
  const options = { showAssociations: true, showAssociationClasses: true, showOperations: true, showMemberValues: true };
  if (process.argv.includes('--workspace')) {
    process.stdout.write(serializeUmlWorkspaceJson(workspace));
  } else if (process.argv.includes('--svg')) {
    const { image } = await renderNativeClassView(workspace, 'loan-details', options);
    process.stdout.write(image.svg);
  } else {
    const projection = projectNativeClassView(workspace, 'loan-details', options);
    const [binding] = projection.associationClasses;
    console.log(binding.associationClass.ref, binding.ends.map(end => end.occurrenceId).join(' ↔ '));
  }
}
