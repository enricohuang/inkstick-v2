import { pathToFileURL } from 'node:url';
import { prepareNativeClassViewArtifacts, serializeUmlWorkspaceJson } from '@inkstick/core';
import { libraryAssociationWorkspace } from './library-association-view.mjs';

export async function libraryViewArtifacts({ format = 'svg' } = {}) {
  return prepareNativeClassViewArtifacts(libraryAssociationWorkspace(), 'loan-details', {
    format, showAssociations: true,
    umlDi: { resource: 'urn:example:library-artifact-diagram', diagramId: 'LibraryLoans' },
  });
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv.includes('--workspace')) {
    process.stdout.write(serializeUmlWorkspaceJson(libraryAssociationWorkspace()));
  } else {
    const { manifest } = await libraryViewArtifacts({ format: process.argv.includes('--png') ? 'png' : 'svg' });
    process.stdout.write(JSON.stringify(manifest, null, 2) + '\n');
  }
}
