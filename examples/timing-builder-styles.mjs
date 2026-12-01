import { diagram } from '@inkstick/core';

const model = diagram('timing', { title: 'Receiving a package', duration: 20, unit: 's' })
  .track('Door', 'Receiving door', ['Closed', 'Open'], 'Closed', {
    background: '#dceeff', text: { color: 'navy', size: 21 },
  })
  .change('Door', 4, 'Open')
  .signal({ id: 'Slip', label: 'Delivery slip', mode: 'concise', states: ['Blank', 'Signed'], initial: 'Blank' })
  .change('Slip', 10, 'Signed', { background: 'wheat', fill: 'solid', text: { color: 'purple', size: 24 } })
  .build();

process.stdout.write(JSON.stringify(model, null, 2) + '\n');
