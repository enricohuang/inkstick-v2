import { pathToFileURL } from 'node:url';
import { projectNativeClassView, renderNativeClassView } from '@inkstick/core';
import { libraryClassWorkspace } from './library-class-view.mjs';
import { libraryRef } from './library-workspace.mjs';

const refs = (...ids) => ids.map(ref => ({ ref }));
const element = (id, metaclass, properties) => ({ id, metaclass, properties });
const occurrence = (id, ref) => ({ id, element: libraryRef(ref) });

export function libraryInterfaceWorkspace() {
  const workspace = libraryClassWorkspace();
  const elements = workspace.model.resources[0].elements;
  elements[0].properties.packagedElement.push(...refs('Recordable', 'Lendable'));
  const book = elements.find(({ id }) => id === 'Book');
  book.properties.interfaceRealization = refs('fulfills');
  elements.push(
    element('Recordable', 'Interface', { name: ['Recordable'] }),
    element('Lendable', 'Interface', {
      name: ['Lendable'], generalization: refs('recordedLoan'),
      ownedAttribute: refs('reader'), ownedOperation: refs('lend'),
    }),
    element('recordedLoan', 'Generalization', { general: refs('Recordable') }),
    element('fulfills', 'InterfaceRealization', { name: ['fulfills contract'], contract: refs('Lendable') }),
    element('reader', 'Property', { name: ['reader'], visibility: ['public'], type: refs('Member') }),
    element('lend', 'Operation', { name: ['lend'], visibility: ['public'] }),
  );
  workspace.views.push({
    id: 'interface-contract', kind: 'class', title: 'Library lending contract',
    occurrences: [
      occurrence('book', 'Book'),
      occurrence('recordable', 'Recordable'),
      occurrence('lendable', 'Lendable'),
      occurrence('realizes', 'fulfills'),
      occurrence('specializes', 'recordedLoan'),
    ],
  });
  return workspace;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const workspace = libraryInterfaceWorkspace();
  const options = { showInterfaces: true, showOperations: true };
  if (process.argv.includes('--svg')) {
    const result = await renderNativeClassView(workspace, 'interface-contract', {
      ...options, renderer: process.argv.includes('--excalidraw') ? 'excalidraw' : 'inkstick',
    });
    process.stdout.write(result.image.svg);
  } else {
    const projection = projectNativeClassView(workspace, 'interface-contract', options);
    for (const item of projection.interfaceRealizations) {
      console.log(`${item.implementingClassifier.ref} realizes ${item.contract.ref}`);
    }
  }
}
