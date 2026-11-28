import { pathToFileURL } from 'node:url';
import { buildNativeUmlWorkspace, renderNativeClassView } from '@inkstick/core';

export const authoredResource = 'urn:example:locker-authoring';

export function lockerAuthoringDeclarations() {
  return {
    umlVersion: '2.5.1', resource: authoredResource, name: 'Parcel operations', modelAlias: 'ParcelModel', primitiveTypes: true,
    declarations: [{
      kind: 'package', alias: 'Pickup', name: 'Pickup service', declarations: [
        { kind: 'class', alias: 'Locker', name: 'Parcel locker', attributes: [
          { alias: 'capacity', name: 'capacity', type: 'Integer', lower: '0', upper: '1',
            visibility: 'private', default: { kind: 'Integer', value: '40' },
            source: { name: 'locker-declarations.json', line: 8, column: 5 } },
          { alias: 'availability', name: 'availability', type: 'Availability' },
        ], operations: [
          { alias: 'allocate', name: 'allocate', parameters: [
            { alias: 'quantity', name: 'quantity', direction: 'in', type: 'Integer' },
            { alias: 'ticket', name: 'ticket', direction: 'return', type: 'Ticket' },
          ] },
        ] },
        { kind: 'interface-realization', alias: 'implements', implementing: 'Locker', contract: 'PickupPort' },
        { kind: 'generalization', alias: 'specializes', specific: 'Locker', general: 'PickupUnit' },
        { kind: 'class', alias: 'PickupUnit', name: 'Pickup unit' },
        { kind: 'interface', alias: 'PickupPort', name: 'Pickup port' },
        { kind: 'datatype', alias: 'Ticket', name: 'Ticket' },
        { kind: 'enumeration', alias: 'Availability', name: 'Availability', literals: [
          { alias: 'free', name: 'free' }, { alias: 'occupied', name: 'occupied' },
        ] },
      ],
    }],
    views: [{
      id: 'lockers', kind: 'class', title: 'Parcel pickup types',
      occurrences: [
        { alias: 'locker', element: 'Pickup::Locker' },
        { alias: 'unit', element: 'Pickup::PickupUnit' },
        { alias: 'port', element: 'Pickup::PickupPort' },
        { alias: 'ticket', element: 'Pickup::Ticket' },
        { alias: 'availability', element: 'Pickup::Availability' },
        { alias: 'specialization', element: 'Pickup::specializes' },
        { alias: 'realization', element: 'Pickup::implements' },
      ],
    }],
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = buildNativeUmlWorkspace(lockerAuthoringDeclarations());
  if (process.argv.includes('--svg')) {
    const renderer = process.argv.includes('--excalidraw') ? 'excalidraw' : 'inkstick';
    const { image } = await renderNativeClassView(result.workspace, 'lockers', {
      renderer, showOperations: true, showMemberValues: true, showInterfaces: true, showStructuralTypes: true,
    });
    process.stdout.write(image.svg);
  } else {
    const output = process.argv.includes('--workspace') ? result.workspace
      : { types: result.aliases.filter(binding => binding.metaclass === 'Class').map(binding => binding.alias), work: result.work };
    console.log(JSON.stringify(output, null, 2));
  }
}
