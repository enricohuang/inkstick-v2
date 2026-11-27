import { pathToFileURL } from 'node:url';
import {
  exportUmlDiagramXmi, importUmlDiagramXmi, renderNativeClassView, serializeUmlDiagramJson,
  umlDiagramXmiProfile,
} from '@inkstick/core';
import { libraryAssociationWorkspace } from './library-association-view.mjs';
import { libraryOperationWorkspace } from './library-operation-view.mjs';

export async function measuredLibraryView({ renderer = 'inkstick', associations = false } = {}) {
  const workspace = associations ? libraryAssociationWorkspace() : libraryOperationWorkspace();
  return renderNativeClassView(workspace, associations ? 'loans' : 'catalogue', {
    renderer, showAssociations: associations, showOperations: true,
    umlDi: { resource: 'urn:example:library-measured-diagram', diagramId: 'LibraryView' },
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { umlDi } = await measuredLibraryView({
    renderer: process.argv.includes('--excalidraw') ? 'excalidraw' : 'inkstick',
    associations: process.argv.includes('--associations'),
  });
  if (process.argv.includes('--diagram')) {
    process.stdout.write(serializeUmlDiagramJson(umlDi.document));
  } else {
    const bundle = exportUmlDiagramXmi(umlDi.document, { profile: umlDiagramXmiProfile });
    if (process.argv.includes('--bundle')) {
      process.stdout.write(JSON.stringify(bundle, null, 2) + '\n');
    } else {
      const { document } = importUmlDiagramXmi(bundle);
      console.log(`${umlDi.viewId} has ${document.resources[0].elements.length} diagram elements across ${bundle.resources.length} XML documents.`);
    }
  }
}
