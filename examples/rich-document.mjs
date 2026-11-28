import { diagram, renderSvg } from '@inkstick/core';

const manifest = [
  '= Transfer handoff',
  '<#aliceblue,#navy>|=Parcel|=State|',
  '|Box 17|<r>Loaded|',
  '|Box 18|<r>Waiting|',
  '# Check the seal',
  '|_ Dispatch',
  '  |_ East bay',
  '  |_ Maintenance gate',
  '--Receipt--',
  '<code>',
  '  read(parcel)',
  '</code>',
].join('\n');
const options = { header: { text: manifest, textFormat: 'creole', alignment: 'left' } };
const model = diagram('class', options).class('Parcel').class('Shipment')
  .associate('Parcel', 'Shipment', { label: 'packed for' });
process.stdout.write(await renderSvg(model));
