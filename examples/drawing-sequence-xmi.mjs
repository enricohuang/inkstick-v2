import { pathToFileURL } from 'node:url';
import { diagram, exportXmi } from '@inkstick/core';

export function pickupInteraction() {
  return diagram('sequence', { title: 'Parcel pickup' })
    .participant('clerk', 'Desk clerk', { kind: 'actor' })
    .participant('locker', 'Parcel locker')
    .message('clerk', 'locker', 'scan(label)')
    .activate('locker', undefined, 'pickup')
    .fragment('opt', [
      { guard: 'ticket < expiration', build: branch => branch.message('locker', 'clerk', 'release') },
    ])
    .message('locker', 'clerk', 'confirmed', { kind: 'reply' })
    .deactivate('locker', 'pickup');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = exportXmi(pickupInteraction(), { dialect: process.argv.includes('--argo') ? 'argo' : 'star' });
  process.stdout.write(result.xml);
}
