import { obfuscate, renderSvg } from '@inkstick/core';

const source = 'title Northern warehouse\nclass Warehouse\nclass Shipment\nWarehouse "1" -- "0..*" Shipment : sends';
const model = obfuscate(source);
if (process.argv.includes('--svg')) process.stdout.write(await renderSvg(model, { metadata: true }));
else console.log(JSON.stringify(model, null, 2));
