import { applyStyleRules, diagram, renderSvg } from '@inkstick/core';

const source = diagram('class', { styleRules: [
  { selector: { target: 'element' }, style: { background: '#e9f2fc', color: '#30456a' } },
  { selector: { target: 'node-header', id: 'Pallet' }, style: { text: { bold: true } } },
] }).class('Pallet').class('Shipment').associate('Pallet', 'Shipment').build();
const visible = applyStyleRules(source);
if (process.argv.includes('--svg')) process.stdout.write(await renderSvg(visible));
else console.log(JSON.stringify(visible, null, 2));
