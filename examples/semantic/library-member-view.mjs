import { pathToFileURL } from 'node:url';
import { projectNativeClassView, renderNativeClassView, serializeUmlWorkspaceJson } from '@inkstick/core';
import { libraryOperationWorkspace } from './library-operation-view.mjs';

const refs = (...ids) => ids.map(ref => ({ ref }));

export function libraryMemberWorkspace() {
  const workspace = libraryOperationWorkspace();
  const elements = workspace.model.resources[0].elements;
  const book = elements.find(item => item.id === 'Book');
  const rare = elements.find(item => item.id === 'RareBook');
  book.properties.ownedAttribute.push(...refs('shelfAccess'));
  rare.properties.ownedAttribute = refs('specialist', 'reservedBy');
  elements.push(
    { id: 'shelfAccess', metaclass: 'Property', properties: {
      name: ['shelf access'], visibility: ['protected'], type: refs('Member'),
      isDerivedUnion: [true], isDerived: [true], isReadOnly: [true],
    } },
    { id: 'specialist', metaclass: 'Property', properties: {
      name: ['specialist'], type: refs('Member'), redefinedProperty: refs('librarian'),
    } },
    { id: 'reservedBy', metaclass: 'Property', properties: {
      name: ['reserved by'], type: refs('Member'), subsettedProperty: refs('shelfAccess'),
    } },
  );
  return workspace;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const workspace = libraryMemberWorkspace();
  const options = { showOperations: true, showInheritedMembers: true, showMemberModifiers: true };
  if (process.argv.includes('--workspace')) {
    process.stdout.write(serializeUmlWorkspaceJson(workspace));
  } else if (process.argv.includes('--svg')) {
    const { image } = await renderNativeClassView(workspace, 'catalogue', {
      ...options, renderer: process.argv.includes('--excalidraw') ? 'excalidraw' : 'inkstick',
    });
    process.stdout.write(image.svg);
  } else {
    const view = projectNativeClassView(workspace, 'catalogue', options);
    for (const member of view.memberDetails.filter(item => item.viewClassifier.ref === 'RareBook')) {
      console.log(member.member.ref, member.declaringClassifier.ref, member.inherited);
    }
  }
}
