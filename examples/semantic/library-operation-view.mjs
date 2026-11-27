import { pathToFileURL } from 'node:url';
import { projectNativeClassView, renderNativeClassView } from '@inkstick/core';
import { libraryClassWorkspace } from './library-class-view.mjs';

const refs = (...ids) => ids.map(ref => ({ ref }));
const element = (id, metaclass, properties = {}) => ({ id, metaclass, properties });

export function libraryOperationWorkspace() {
  const workspace = libraryClassWorkspace();
  const elements = workspace.model.resources[0].elements;
  const book = elements.find(({ id }) => id === 'Book');
  book.properties.ownedOperation = refs('reserve', 'cancel');
  book.properties.isAbstract = [true];
  elements.push(
    element('cancel', 'Operation', { name: ['cancel'], visibility: ['public'], isAbstract: [true] }),
    element('reserve', 'Operation', {
      name: ['reserve'], visibility: ['protected'], isStatic: [true], isQuery: [true],
      ownedParameter: refs('requested', 'matched', 'options', 'result'),
    }),
    element('requested', 'Parameter', { name: ['requested'], type: refs('Book') }),
    element('matched', 'Parameter', { name: ['matched'], type: refs('Member'), direction: ['out'] }),
    element('options', 'Parameter', { direction: ['inout'] }),
    element('result', 'Parameter', { type: refs('Member'), direction: ['return'] }),
  );
  return workspace;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const workspace = libraryOperationWorkspace();
  const options = { showOperations: true };
  if (process.argv.includes('--svg')) {
    const { image } = await renderNativeClassView(workspace, 'catalogue', {
      ...options, renderer: process.argv.includes('--excalidraw') ? 'excalidraw' : 'inkstick',
    });
    process.stdout.write(image.svg);
  } else {
    for (const row of projectNativeClassView(workspace, 'catalogue', options).operations) {
      console.log(row.text);
    }
  }
}
