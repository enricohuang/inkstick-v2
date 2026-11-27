import { pathToFileURL } from 'node:url';
import { projectNativeClassView, renderNativeClassView, serializeUmlWorkspaceJson } from '@inkstick/core';
import { libraryRef, libraryWorkspace } from './library-workspace.mjs';

const refs = (...ids) => ids.map(ref => ({ ref }));
const record = (id, metaclass, properties) => ({ id, metaclass, properties });
const occurrence = ref => ({ id: ref, element: libraryRef(ref) });

export function libraryHandoffWorkspace() {
  const workspace = structuredClone(libraryWorkspace());
  const elements = workspace.model.resources[0].elements;
  elements[0].properties.packagedElement.push(...refs('Librarian', 'Handoff'));
  elements.push(
    record('Librarian', 'Class', { name: ['Librarian'] }),
    record('Handoff', 'Association', {
      name: ['Loan handoff'], memberEnd: refs('handoffMember', 'handoffBook', 'handoffStaff'),
      ownedEnd: refs('handoffMember', 'handoffBook', 'handoffStaff'),
      navigableOwnedEnd: refs('handoffStaff'),
    }),
    record('handoffBook', 'Property', { name: ['volume'], type: refs('Book') }),
    record('handoffMember', 'Property', { name: ['recipient'], type: refs('Member') }),
    record('handoffStaff', 'Property', { name: ['processed by'], type: refs('Librarian') }),
  );

  workspace.views.push({
    id: 'handoff', kind: 'class', title: 'Library loan handoff',
    occurrences: ['Book', 'Member', 'Librarian', 'Handoff'].map(occurrence),
  }, {
    id: 'staff-review', kind: 'class', title: 'Loan handoff review',
    occurrences: [
      occurrence('Book'), occurrence('Member'), occurrence('Librarian'),
      { ...occurrence('Book'), id: 'review-copy' },
      {
        ...occurrence('Handoff'), associationEndBindings: [
          { end: libraryRef('handoffStaff'), occurrence: 'Librarian' },
          { end: libraryRef('handoffMember'), occurrence: 'Member' },
          { end: libraryRef('handoffBook'), occurrence: 'review-copy' },
        ],
      },
    ],
  });
  return workspace;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const workspace = libraryHandoffWorkspace();
  const options = { showAssociations: true, showNaryAssociations: true };
  if (process.argv.includes('--workspace')) {
    process.stdout.write(serializeUmlWorkspaceJson(workspace));
  } else if (process.argv.includes('--svg')) {
    const { image } = await renderNativeClassView(workspace, 'handoff', {
      ...options, renderer: process.argv.includes('--excalidraw') ? 'excalidraw' : 'inkstick',
    });
    process.stdout.write(image.svg);
  } else {
    const [handoff] = projectNativeClassView(workspace, 'staff-review', options).naryAssociations;
    for (const end of handoff.ends) console.log(`${end.role} ${end.multiplicityLabel} → ${end.occurrenceId}`);
  }
}
