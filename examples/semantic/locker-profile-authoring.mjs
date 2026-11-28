import { pathToFileURL } from 'node:url';
import { buildNativeUmlWorkspace, NativeProfileIndex, serializeUmlWorkspaceJson } from '@inkstick/core';

const definitions = 'urn:example:parcel-audit:definitions';
const use = 'urn:example:parcel-audit:model';

export function lockerProfileDeclarations() {
  return {
    umlVersion: '2.5.1',
    resources: [
      {
        resource: use, name: 'Parcel auditing',
        declarations: [
          { kind: 'class', alias: 'Depot', name: 'Pickup depot' },
          {
            kind: 'profile', alias: 'Local', name: 'Local profiles', namespace: 'urn:example:parcel-audit:local',
            imports: [
              { kind: 'package-import', alias: 'audit', target: { resource: definitions, alias: 'Audit' } },
              { kind: 'element-import', alias: 'report', as: 'Reportable',
                target: { resource: definitions, alias: 'Audit::Tracked' } },
            ],
            stereotypes: [],
            nestedProfiles: [
              { kind: 'profile', alias: 'Courier', name: 'Courier audit',
                namespace: 'urn:example:parcel-audit:courier', stereotypes: [] },
            ],
          },
        ],
      },
      {
        resource: definitions, name: 'Audit definitions',
        declarations: [{
          kind: 'profile', alias: 'Audit', name: 'Audit', namespace: 'urn:example:parcel-audit',
          enumerations: [{ alias: 'Urgency', name: 'Urgency', literals: [
            { alias: 'routine', name: 'routine' }, { alias: 'priority', name: 'priority' },
          ] }],
          stereotypes: [
            {
              alias: 'Reported', name: 'Reported', isAbstract: true,
              tags: [{ alias: 'urgency', name: 'urgency', type: 'Audit::Urgency',
                default: { kind: 'Enumeration', type: 'Audit::Urgency', literal: 'Audit::Urgency::routine' } }],
            },
            {
              alias: 'Tracked', name: 'Tracked', generalizations: [{ alias: 'previous', general: 'Reported' }],
              extensions: [
                { alias: 'classExtension', target: 'Class', baseAlias: 'classBase', baseLower: 0 },
                { alias: 'associationExtension', target: 'Association', baseAlias: 'associationBase', baseLower: 0 },
              ],
            },
          ],
        }],
      },
    ],
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { workspace } = buildNativeUmlWorkspace(lockerProfileDeclarations());
  if (process.argv.includes('--workspace')) {
    process.stdout.write(serializeUmlWorkspaceJson(workspace));
  } else {
    const index = new NativeProfileIndex(workspace.model, { expandedProfiles: true });
    for (const profile of index.profiles()) {
      console.log(profile.name, profile.stereotypes.map(stereotype => ({
        name: stereotype.name,
        targets: stereotype.extensions.map(role => role.target),
      })));
    }
  }
}
