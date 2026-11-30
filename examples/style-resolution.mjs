import { diagram, resolveStyle } from '@inkstick/core';

const model = diagram('class', { styleRules: [
  { selector: { target: 'element' }, style: { color: 'navy', background: '#e8f6f9' } },
  { selector: { target: 'node-header', kind: 'class' }, style: { text: { bold: true } } },
] }).class('Pallet').build();
const heading = resolveStyle(model, { target: 'node-header', kind: 'class', id: 'Pallet' }, undefined, ['element']);
console.log(JSON.stringify(heading, null, 2));
