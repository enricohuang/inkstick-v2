import { diagram, renderSvg } from '@inkstick/core';

const model = diagram('sequence', { textFormat: 'creole' })
  .participant('Courier', '= Courier\n<code>\nroute_id\n</code>')
  .participant('Dispatch')
  .message('Courier', 'Dispatch', '|=Parcel|=Destination|\n|Box 17|East bay|')
  .message('Dispatch', 'Courier', '<size:26>Confirmed</size>', { kind: 'reply' });
process.stdout.write(await renderSvg(model));
