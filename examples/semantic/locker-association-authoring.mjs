import { pathToFileURL } from 'node:url';
import { buildNativeUmlWorkspace, renderNativeClassView } from '@inkstick/core';
import { lockerAuthoringDeclarations } from './locker-authoring.mjs';

export function lockerAssociationDeclarations() {
  const input = lockerAuthoringDeclarations();
  input.declarations[0].declarations.push(
    { kind: 'class', alias: 'Courier', name: 'Courier' },
    { kind: 'class', alias: 'Depot', name: 'Parcel depot' },
    {
      kind: 'association-class', alias: 'Reservation', name: 'Reservation',
      attributes: [{ alias: 'active', name: 'active', type: 'Boolean', default: { kind: 'Boolean', value: true } }],
      ends: [
        { alias: 'locker', name: 'locker', type: 'Locker', qualifiers: [{ alias: 'code', name: 'code', type: 'Integer' }] },
        { alias: 'courier', name: 'courier', type: 'Courier', owner: 'Locker', navigable: true },
      ],
    },
    {
      kind: 'association', alias: 'Handoff', name: 'Parcel handoff', ends: [
        { alias: 'locker', name: 'destination', type: 'Locker' },
        { alias: 'courier', name: 'carrier', type: 'Courier' },
        { alias: 'depot', name: 'origin', type: 'Depot' },
      ],
    },
  );
  input.views.push({
    id: 'handoff', kind: 'class', title: 'Parcel handoff',
    occurrences: [
      { alias: 'locker-physical', element: 'Pickup::Locker' },
      { alias: 'locker-record', element: 'Pickup::Locker' },
      { alias: 'courier', element: 'Pickup::Courier' },
      { alias: 'depot', element: 'Pickup::Depot' },
      { alias: 'reservation', element: 'Pickup::Reservation', associationEnds: [
        { end: 'Pickup::Reservation::locker', occurrence: 'locker-record' },
        { end: 'Pickup::Reservation::courier', occurrence: 'courier' },
      ] },
      { alias: 'handoff-rel', element: 'Pickup::Handoff', associationEndBindings: [
        { end: 'Pickup::Handoff::locker', occurrence: 'locker-physical' },
        { end: 'Pickup::Handoff::courier', occurrence: 'courier' },
        { end: 'Pickup::Handoff::depot', occurrence: 'depot' },
      ] },
    ],
  });
  return input;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = buildNativeUmlWorkspace(lockerAssociationDeclarations());
  if (process.argv.includes('--svg')) {
    const renderer = process.argv.includes('--excalidraw') ? 'excalidraw' : 'inkstick';
    const { image } = await renderNativeClassView(result.workspace, 'handoff', {
      renderer, showAssociations: true, showNaryAssociations: true, showAssociationClasses: true,
      showAssociationQualifiers: true, showMemberValues: true,
    });
    process.stdout.write(image.svg);
  } else {
    console.log(JSON.stringify(process.argv.includes('--workspace') ? result.workspace
      : result.aliases.filter(item => item.metaclass.startsWith('Association')), null, 2));
  }
}
