import { pathToFileURL } from 'node:url';
import { projectNativeClassView, renderNativeClassView } from '@inkstick/core';
import { libraryRef, libraryWorkspace } from './library-workspace.mjs';

export function libraryAssociationWorkspace() {
  const workspace = structuredClone(libraryWorkspace());
  const elements = workspace.model.resources[0].elements;
  const association = elements.find(element => element.id === 'Borrowing');
  association.properties.ownedEnd = [{ ref: 'memberEnd' }];
  const member = elements.find(element => element.id === 'Member');
  member.properties.ownedAttribute = [{ ref: 'bookEnd' }];
  const books = elements.find(element => element.id === 'bookEnd');
  books.properties.name = ['borrowed books'];
  books.properties.aggregation = ['shared'];
  books.properties.lowerValue = [{ ref: 'noLoans' }];
  books.properties.upperValue = [{ ref: 'manyLoans' }];
  elements.push(
    { id: 'noLoans', metaclass: 'LiteralInteger', properties: { value: [{ integer: '0' }] } },
    { id: 'manyLoans', metaclass: 'LiteralUnlimitedNatural', properties: { value: [{ unlimited: '*' }] } },
  );

  const detail = structuredClone(workspace.views[0]);
  detail.id = 'loan-details';
  detail.title = 'Selected display of borrowing';
  detail.occurrences.splice(2, 0, { id: 'book-for-review', element: libraryRef('Book') });
  detail.occurrences.at(-1).associationEnds[0].occurrence = 'book-for-review';
  workspace.views.push(detail);
  return workspace;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const workspace = libraryAssociationWorkspace();
  const showAssociations = true;
  if (process.argv.includes('--svg')) {
    const { image } = await renderNativeClassView(workspace, 'loans', {
      showAssociations, renderer: process.argv.includes('--excalidraw') ? 'excalidraw' : 'inkstick',
    });
    process.stdout.write(image.svg);
  } else {
    const { associations } = projectNativeClassView(workspace, 'loan-details', { showAssociations });
    for (const end of associations[0].ends) {
      console.log(end.occurrenceId, end.role, end.multiplicityLabel, end.navigationSource, end.aggregation);
    }
  }
}
