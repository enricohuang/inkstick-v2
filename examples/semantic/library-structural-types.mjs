import { pathToFileURL } from 'node:url';
import { projectNativeClassView, renderNativeClassView } from '@inkstick/core';
import { libraryClassWorkspace } from './library-class-view.mjs';
import { libraryRef } from './library-workspace.mjs';

const registryUri = 'urn:example:library-shelf-registry';
const refs = (...ids) => ids.map(ref => ({ ref }));
const record = (id, metaclass, properties) => ({ id, metaclass, properties });
const registryRef = ref => ({ resource: registryUri, ref });

export function libraryStructuralWorkspace() {
  const workspace = libraryClassWorkspace();
  const elements = workspace.model.resources[0].elements;
  elements[0].properties.packagedElement.push(...refs('LoanState', 'ReviewState', 'ArchiveShelf'));
  elements.push(
    record('LoanState', 'Enumeration', {
      name: ['LoanState'], ownedAttribute: refs('journal'), ownedOperation: refs('isClosed'),
      ownedLiteral: refs('Current', 'Waiting'),
    }),
    record('Waiting', 'EnumerationLiteral', { name: ['+ Waiting'] }),
    record('Current', 'EnumerationLiteral', { name: ['Current'] }),
    record('journal', 'Property', { name: ['journal'], type: refs('ArchiveShelf'), isReadOnly: [true] }),
    record('isClosed', 'Operation', { name: ['isClosed'] }),
    record('ReviewState', 'Enumeration', { name: ['ReviewState'] }),
    record('ArchiveShelf', 'DataType', {
      name: ['ArchiveShelf'], ownedAttribute: refs('position'),
      ownedOperation: refs('next'), generalization: refs('sharesNumbering'),
    }),
    record('position', 'Property', { name: ['position'], type: [registryRef('ShelfPosition')] }),
    record('next', 'Operation', { name: ['next'], ownedParameter: refs('following') }),
    record('following', 'Parameter', { type: [registryRef('ShelfPosition')], direction: ['return'] }),
    record('sharesNumbering', 'Generalization', { general: [registryRef('ShelfNumber')] }),
  );
  workspace.model.resources.push({
    uri: registryUri, elements: [
      record('Registry', 'Package', { name: ['Registry'], packagedElement: refs('ShelfNumber', 'ShelfPosition') }),
      record('ShelfNumber', 'DataType', { name: ['ShelfNumber'] }),
      record('ShelfPosition', 'PrimitiveType', { name: ['ShelfPosition'] }),
    ],
  });
  workspace.views.push(
    { id: 'storage-types', kind: 'class', title: 'Library storage types',
      occurrences: [
        ...['LoanState', 'ReviewState', 'ArchiveShelf', 'sharesNumbering'].map(ref => ({ id: ref, element: libraryRef(ref) })),
        ...['ShelfNumber', 'ShelfPosition'].map(ref => ({ id: ref, element: registryRef(ref) })),
      ] },
    { id: 'loan-types', kind: 'class', title: 'Native loan states',
      occurrences: [{ id: 'loanStates', element: libraryRef('LoanState') }] },
  );
  return workspace;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const workspace = libraryStructuralWorkspace();
  const viewId = 'storage-types';
  const options = { showStructuralTypes: true, showOperations: true };
  if (process.argv.includes('--svg')) {
    const { image } = await renderNativeClassView(workspace, viewId, {
      ...options, renderer: process.argv.includes('--excalidraw') ? 'excalidraw' : 'inkstick',
    });
    process.stdout.write(image.svg);
  } else {
    for (const type of projectNativeClassView(workspace, viewId, options).structuralTypes) {
      console.log(type.element.ref, type.metaclass, type.literals.map(literal => literal.text).join(', '));
    }
  }
}
