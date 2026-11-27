import { pathToFileURL } from 'node:url';
import { projectNativeClassView, renderNativeClassView } from '@inkstick/core';
import { libraryRef, libraryWorkspace } from './library-workspace.mjs';

const refs = (...ids) => ids.map(ref => ({ ref }));
const element = (id, metaclass, properties = {}) => ({ id, metaclass, properties });
const occurrence = (id, ref, parent) => ({
  id, element: libraryRef(ref), ...(parent === undefined ? {} : { parent }),
});

export function libraryClassWorkspace() {
  const document = structuredClone(libraryWorkspace());
  const elements = document.model.resources[0].elements;
  elements[0].properties.packagedElement.push(...refs('RareBook', 'requests'));
  const book = elements.find(({ id }) => id === 'Book');
  book.properties.ownedAttribute = refs('holders', 'librarian');
  elements.push(
    element('RareBook', 'Class', { name: ['RareBook'], generalization: refs('specializesBook') }),
    element('specializesBook', 'Generalization', { general: refs('Book') }),
    element('requests', 'Dependency', { name: ['requests'], client: refs('Member'), supplier: refs('RareBook') }),
    element('librarian', 'Property', { name: ['librarian'], type: refs('Member') }),
    element('holders', 'Property', {
      name: ['holders'], visibility: ['private'], type: refs('Member'),
      isReadOnly: [true], isOrdered: [true], isUnique: [false], isStatic: [true],
      lowerValue: refs('noHolders'), upperValue: refs('unlimitedHolders'),
    }),
    element('noHolders', 'LiteralInteger', { value: [{ integer: '0' }] }),
    element('unlimitedHolders', 'LiteralUnlimitedNatural', { value: [{ unlimited: '*' }] }),
  );
  document.views.push({
    id: 'catalogue', kind: 'class', title: 'Library catalogue',
    occurrences: [
      occurrence('library', 'Library'),
      occurrence('book', 'Book', 'library'),
      occurrence('rare book', 'RareBook', 'library'),
      occurrence('member', 'Member'),
      occurrence('specific → general', 'specializesBook'),
      occurrence('request', 'requests'),
    ],
  });
  return document;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const workspace = libraryClassWorkspace();
  if (process.argv.includes('--svg')) {
    const { image } = await renderNativeClassView(workspace, 'catalogue', {
      renderer: process.argv.includes('--excalidraw') ? 'excalidraw' : 'inkstick',
    });
    process.stdout.write(image.svg);
  } else if (process.argv.includes('--workspace')) {
    process.stdout.write(JSON.stringify(workspace, null, 2) + '\n');
  } else {
    const view = projectNativeClassView(workspace, 'catalogue');
    process.stdout.write(JSON.stringify(view.diagram, null, 2) + '\n');
  }
}
