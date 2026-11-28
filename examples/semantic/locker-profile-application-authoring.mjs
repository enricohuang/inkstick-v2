import { pathToFileURL } from 'node:url';
import {
  buildNativeUmlWorkspace, projectNativeClassView, renderNativeClassView, serializeUmlWorkspaceJson,
} from '@inkstick/core';
import { lockerProfileDeclarations } from './locker-profile-authoring.mjs';

export function lockerProfileApplicationDeclarations() {
  const input = lockerProfileDeclarations();
  const [model, definitions] = input.resources;
  const definition = alias => ({ resource: definitions.resource, alias: 'Audit::' + alias });
  model.modelAlias = 'AuditModel';
  model.declarations.push({ kind: 'class', alias: 'Courier', name: 'Parcel courier' });
  const occurrences = [
    { alias: 'depot', element: 'Depot' }, { alias: 'courier', element: 'Courier' },
  ];
  for (const [alias, name] of [['Booking', 'Booking record'], ['Transfer', 'Parcel transfer']]) {
    model.declarations.push({
      kind: 'association-class', alias, name, ends: [
        { alias: 'origin', type: 'Depot', name: 'origin' },
        { alias: 'carrier', type: 'Courier', name: 'carrier' },
      ],
    });
    occurrences.push({
      alias, element: alias, associationEnds: [
        { end: alias + '::origin', occurrence: 'depot' },
        { end: alias + '::carrier', occurrence: 'courier' },
      ],
    });
  }
  model.declarations.push({
    kind: 'profile-application', alias: 'ApplyAudit', package: 'AuditModel', profile: 'Local',
    instances: [
      {
        alias: 'auditBooking', stereotype: definition('Tracked'), base: 'Booking',
        baseProperties: [definition('Tracked::classBase')],
        values: [{ property: definition('Reported::urgency'), values: [{ element: definition('Urgency::priority') }] }],
      },
      {
        alias: 'auditTransfer', stereotype: definition('Tracked'), base: 'Transfer',
        baseProperties: [definition('Tracked::associationBase')],
      },
    ],
  });
  input.views = [{ kind: 'class', id: 'audited', title: 'Audited parcels', occurrences }];
  return input;
}

export function lockerProfileApplicationView() {
  const result = buildNativeUmlWorkspace(lockerProfileApplicationDeclarations(), { completeProfileApplications: true });
  const booking = result.stereotypeApplications.find(row => row.alias === 'ApplyAudit::auditBooking');
  const tag = result.aliases.find(row => row.alias === 'Audit::Reported::urgency');
  return {
    result,
    options: {
      showAssociations: true, showAssociationClasses: true,
      profileDisplay: { taggedValues: [{ instance: booking.instance, property: tag.element }] },
    },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { result: { workspace }, options } = lockerProfileApplicationView();
  if (process.argv.includes('--workspace')) {
    process.stdout.write(serializeUmlWorkspaceJson(workspace));
  } else if (process.argv.includes('--svg')) {
    const renderer = process.argv.includes('--excalidraw') ? 'excalidraw' : 'inkstick';
    const { image } = await renderNativeClassView(workspace, 'audited', { ...options, renderer });
    process.stdout.write(image.svg);
  } else {
    const { profileApplications } = projectNativeClassView(workspace, 'audited', options);
    for (const binding of profileApplications) console.log(binding.label.replaceAll('\n', ' '));
  }
}
