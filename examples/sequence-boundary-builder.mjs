import { diagram, renderSvg } from '@inkstick/core';

const pickup = diagram('sequence', { title: 'Collect a signed parcel', seed: 47 })
  .participant('Desk', 'Pickup desk')
  .participant('Locker', 'Parcel locker')
  .incoming('Desk', 'Scan the parcel code', { id: 'scan' })
  .message('Desk', 'Locker', 'Open the compartment')
  .found('Locker', 'Report the sensor signal', { id: 'sensor', side: 'right', short: true, kind: 'async' })
  .lost('Desk', 'Notify the courier', { id: 'notify', side: 'left', kind: 'async' })
  .outgoing('Desk', 'Send the signed receipt', { id: 'receipt', kind: 'reply' })
  .build();

process.stdout.write(process.argv.includes('--model')
  ? JSON.stringify(pickup, null, 2) + '\n' : await renderSvg(pickup));
