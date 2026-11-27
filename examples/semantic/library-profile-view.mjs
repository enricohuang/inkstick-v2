import { pathToFileURL } from 'node:url';
import {
  nativeProfileLibraries, NativeProfileRepository, projectNativeClassView, renderNativeClassView,
} from '@inkstick/core';
import { libraryClassWorkspace } from './library-class-view.mjs';
import { libraryRef } from './library-workspace.mjs';

const profileUri = 'urn:example:library-quality';
export const catalogueProfileRef = ref => ({ resource: profileUri, ref });

export function libraryProfileView() {
  const workspace = libraryClassWorkspace();
  const repository = new NativeProfileRepository(workspace.model);
  const transaction = repository.beginTransaction();
  const { String: string, Boolean: boolean } = nativeProfileLibraries().primitives.types;
  const profile = transaction.defineProfile({
    uri: profileUri, id: 'Quality',
    name: 'Quality', namespace: 'urn:example:library-quality:v1',
    stereotypes: [
      { id: 'Audited', name: 'Audited', extends: 'Class', tags: [
        { id: 'reviewer', name: 'reviewer', type: string, lower: '0', upper: '1' },
        { id: 'reviewed', name: 'reviewed', type: boolean, default: false },
      ] },
      { id: 'Record', name: 'Record', extends: 'Property' },
    ],
  });
  transaction.applyProfile({ id: 'libraryQuality', package: libraryRef('Library'), profile });
  const resource = libraryRef('Book').resource;
  transaction.applyStereotype({
    id: 'bookAudit', resource, profile, stereotype: catalogueProfileRef('Audited'),
    base: libraryRef('Book'), values: [{ property: catalogueProfileRef('reviewer'), values: ['Ada'] }],
  });
  transaction.applyStereotype({
    id: 'holderRecord', resource, profile, stereotype: catalogueProfileRef('Record'), base: libraryRef('holders'),
  });
  transaction.commit();
  workspace.model = repository.snapshot();
  workspace.views.push({
    id: 'book-reviews', kind: 'class', title: 'Catalogue review',
    occurrences: [
      { id: 'book-public', element: libraryRef('Book') },
      { id: 'book-inventory', element: libraryRef('Book') },
    ],
  });
  return {
    workspace,
    profileDisplay: {
      qualifiedNames: 'always',
      taggedValues: [
        { instance: libraryRef('bookAudit'), property: catalogueProfileRef('reviewer') },
        { instance: libraryRef('bookAudit'), property: catalogueProfileRef('reviewed') },
      ],
    },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { workspace, profileDisplay } = libraryProfileView();
  if (process.argv.includes('--svg')) {
    const { image } = await renderNativeClassView(workspace, 'book-reviews', {
      profileDisplay, renderer: process.argv.includes('--excalidraw') ? 'excalidraw' : 'inkstick',
    });
    process.stdout.write(image.svg);
  } else {
    const { profileApplications } = projectNativeClassView(workspace, 'book-reviews', { profileDisplay });
    for (const binding of profileApplications) {
      console.log(binding.occurrenceId, binding.label.replaceAll('\n', ' '));
    }
  }
}
