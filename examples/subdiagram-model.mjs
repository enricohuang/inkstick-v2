import { diagram, parseModel } from '@inkstick/core';

const handoff = diagram('sequence')
  .participant('Courier')
  .participant('Dispatch')
  .message('Courier', 'Dispatch', 'Confirm parcel')
  .build();
const host = diagram('class', {
  textFormat: 'creole',
  subdiagrams: { handoff: { diagram: handoff, scale: 0.75 } },
}).class('Dispatch', 'Dispatch manifest\n<diagram:handoff>').build();
process.stdout.write(JSON.stringify(parseModel(host), null, 2) + '\n');
