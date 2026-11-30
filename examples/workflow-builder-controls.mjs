import { diagram, renderSvg } from '@inkstick/core';

const release = diagram('activity', { title: 'Prepare and verify the shipment', seed: 17 })
  .initial('begin')
  .connector('review', 'R', { style: { background: 'lightblue', fill: 'solid' } })
  .synchronization('release')
  .action('deliver', 'Deliver shipment')
  .final('done')
  .connect('begin', 'review')
  .connect('review', 'release')
  .connect('release', 'deliver')
  .connect('deliver', 'done');

process.stdout.write(await renderSvg(release));
