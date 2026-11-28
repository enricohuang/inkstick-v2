import { diagram, renderText } from '@inkstick/core';

const models = diagram('class')
  .class('Order', 'Order', { attributes: [{ name: 'reference', type: 'String' }], operations: [{ name: 'ship', type: 'Boolean' }] })
  .class('Shipment', 'Shipment', { attributes: [{ name: 'trackingCode', type: 'String' }] })
  .compose('Order', 'Shipment', { label: 'creates' });
const { text } = await renderText(models, { format: 'atxt' });
process.stdout.write(text);
