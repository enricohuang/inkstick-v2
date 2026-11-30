import { diagram, renderSvg } from '@inkstick/core';

const pickup = diagram('sequence', { title: 'Collect a parcel', seed: 47 })
  .participant('Desk', 'Pickup desk')
  .participant('Locker', 'Parcel locker')
  .participant('Archive', 'Receipt archive')
  .box(['Desk', 'Locker'], 'Pickup service', { background: 'lightblue', fill: 'solid' })
  .box(['Locker'], 'Controlled compartment', { background: 'ivory', fill: 'solid' })
  .message('Desk', 'Locker', 'Open the compartment')
  .message('Desk', 'Archive', 'Send the signed receipt')
  .build();

process.stdout.write(process.argv.includes('--model')
  ? JSON.stringify(pickup, null, 2) + '\n' : await renderSvg(pickup));
