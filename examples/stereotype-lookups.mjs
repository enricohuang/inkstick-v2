import { diagram, nodeStereotypeLabels, nodeStereotypes } from '@inkstick/core';

const [gate] = diagram('class').class('Gate', 'Dispatch gate', { stereotypes: [
  { name: 'inspection', label: 'Inspection required', delimiters: 'none' },
  'priority',
] }).toJSON().nodes;

console.log(JSON.stringify({
  selectors: nodeStereotypes(gate),
  captions: nodeStereotypeLabels(gate, 'angle'),
}));
