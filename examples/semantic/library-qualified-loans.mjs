import { pathToFileURL } from 'node:url';
import { projectNativeClassView, renderNativeClassView, serializeUmlWorkspaceJson } from '@inkstick/core';
import { libraryAssociationWorkspace } from './library-association-view.mjs';

const refs = (...ids) => ids.map(ref => ({ ref }));
const element = (id, metaclass, properties) => ({ id, metaclass, properties });

export function libraryQualifiedLoansWorkspace() {
  const workspace = libraryAssociationWorkspace();
  const elements = workspace.model.resources[0].elements;
  elements.find(item => item.id === 'bookEnd').properties.qualifier = refs('edition', 'branch');
  elements.find(item => item.id === 'memberEnd').properties.qualifier = refs('readerCard');
  elements.push(
    element('edition', 'Property', { name: ['edition'], type: refs('Book') }),
    element('branch', 'Property', { name: ['branch'], lowerValue: refs('optionalBranch') }),
    element('optionalBranch', 'LiteralInteger', { value: [{ integer: '0' }] }),
    element('readerCard', 'Property', { name: ['card'], type: refs('Member') }),
  );
  return workspace;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const workspace = libraryQualifiedLoansWorkspace();
  const options = { showAssociations: true, showAssociationQualifiers: true };
  if (process.argv.includes('--workspace')) {
    process.stdout.write(serializeUmlWorkspaceJson(workspace));
  } else if (process.argv.includes('--svg')) {
    const { image } = await renderNativeClassView(workspace, 'loan-details', options);
    process.stdout.write(image.svg);
  } else {
    const { associations } = projectNativeClassView(workspace, 'loan-details', options);
    for (const end of associations[0].ends) console.log(end.occurrenceId, end.qualifiers.map(row => row.name));
  }
}
