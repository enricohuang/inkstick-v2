import { captureStyleTrace, diagram, resolveStyle } from '@inkstick/core';

const model = diagram('class', { styleRules: [
  { selector: { target: 'element' }, style: { color: 'navy' } },
  { selector: { target: 'node', id: 'Pallet' }, style: { text: { bold: true } } },
] }).class('Pallet').build();
const trace = await captureStyleTrace(() => resolveStyle(model, { target: 'node', id: 'Pallet', kind: 'class' }));
console.log(JSON.stringify(trace, null, 2));
