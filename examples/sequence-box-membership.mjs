import { parseModel } from '@inkstick/core';

const exchange = parseModel({
  version: 1,
  type: 'sequence',
  participants: [
    { id: 'Desk', label: 'Pickup desk' },
    { id: 'Locker', label: 'Parcel locker' },
    { id: 'Store', label: 'Receipt archive' },
  ],
  boxes: [
    { label: 'Pickup service', participants: ['Desk', 'Locker'] },
    { label: 'Controlled compartment', participants: ['Locker'] },
  ],
  events: [
    { type: 'message', from: 'Desk', to: 'Locker', label: 'Open the compartment' },
    { type: 'message', from: 'Desk', to: 'Store', label: 'File the receipt' },
  ],
});

process.stdout.write(JSON.stringify(exchange, null, 2) + '\n');
