import { pathToFileURL } from 'node:url';
import { parseUmlWorkspaceJson, SemanticWorkspaceRepository, serializeUmlWorkspaceJson } from '@inkstick/core';

const uri = 'urn:example:library-workspace';
export const libraryRef = ref => ({ resource: uri, ref });
const refs = (...ids) => ids.map(ref => ({ ref }));
const occurrence = (id, ref, fields = {}) => ({ id, element: libraryRef(ref), ...fields });

export function libraryWorkspace() {
  return parseUmlWorkspaceJson({
    format: 'inkstick.uml-workspace', version: 1,
    model: {
      format: 'inkstick.uml-model', version: 1, umlVersion: '2.5.1',
      resources: [{ uri, elements: [
        { id: 'Library', metaclass: 'Package', properties: {
          name: ['Library'], packagedElement: refs('Book', 'Member', 'Borrowing'),
        } },
        { id: 'Book', metaclass: 'Class', properties: { name: ['Book'] } },
        { id: 'Member', metaclass: 'Class', properties: { name: ['Member'] } },
        { id: 'Borrowing', metaclass: 'Association', properties: {
          name: ['Borrowing'], memberEnd: refs('bookEnd', 'memberEnd'), ownedEnd: refs('bookEnd', 'memberEnd'),
        } },
        { id: 'bookEnd', metaclass: 'Property', properties: { name: ['book'], type: refs('Book') } },
        { id: 'memberEnd', metaclass: 'Property', properties: { name: ['borrower'], type: refs('Member') } },
      ] }],
    },
    views: [
      { id: 'loans', kind: 'class', title: 'Library loans', occurrences: [
        occurrence('member', 'Member'),
        occurrence('book', 'Book'),
        occurrence('loan', 'Borrowing', { associationEnds: [
          { end: libraryRef('bookEnd'), occurrence: 'book' },
          { end: libraryRef('memberEnd'), occurrence: 'member' },
        ] }),
      ] },
      { id: 'inventory', kind: 'class', occurrences: [
        occurrence('library', 'Library'),
        occurrence('book', 'Book', { parent: 'library' }),
      ] },
    ],
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const workspace = libraryWorkspace();
  if (process.argv.includes('--json')) {
    process.stdout.write(serializeUmlWorkspaceJson(workspace));
  } else {
    const repo = new SemanticWorkspaceRepository(workspace);
    const edit = repo.beginTransaction().setOccurrenceHidden('inventory', 'library', true);
    edit.model.renameElement(uri, 'Book', 'Catalogue volume');
    edit.commit();
    for (const view of ['loans', 'inventory']) {
      const book = repo.bindings().projectBindings(view).find(item => item.id === 'book');
      console.log(`${view}: ${book.nativeName} (${book.effectiveHidden ? 'hidden' : 'visible'})`);
    }
  }
}
