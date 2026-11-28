import { diagram, renderSvg } from '@inkstick/core';

const model = diagram('class', { textFormat: 'creole' })
  .class('manifest', '= Transfer manifest', {
    attributes: [{ name:'reference', type:'String', visibility:'protected' }],
    body: ['|=Parcel|=State|\n|Box 17|Loaded|', '<code>\n  lookup(reference)\n</code>'],
  })
  .class('shipment','Shipment')
  .compose('manifest','shipment');
process.stdout.write(await renderSvg(model));
