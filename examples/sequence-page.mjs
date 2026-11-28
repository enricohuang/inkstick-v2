import { pathToFileURL } from 'node:url';
import { diagram, renderPage, svgToPng } from '@inkstick/core';

export function pickupPages(options = {}) {
  return diagram('sequence', { title: 'Start pickup', numbering: true, ...options })
    .participant('clerk', 'Desk clerk', { kind: 'actor' })
    .participant('locker', 'Parcel locker')
    .message('clerk', 'locker', 'scan ticket')
    .activate('locker', undefined, 'unlock')
    .pageBreak('Complete pickup')
    .message('locker', 'clerk', 'show compartment', { kind: 'reply' })
    .deactivate('locker', 'unlock');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const number = Number(process.argv[2] ?? '1');
  const page = await renderPage(pickupPages(), number, {
    renderer: process.argv.includes('--excalidraw') ? 'excalidraw' : 'inkstick',
  });
  process.stdout.write(process.argv.includes('--png') ? svgToPng(page.svg) : page.svg);
}
