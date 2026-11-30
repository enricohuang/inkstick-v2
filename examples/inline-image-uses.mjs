import { diagram, diagramImageUses } from '@inkstick/core';

const model = diagram('class', {
  textFormat: 'creole',
  title: 'Loading plan',
  legend: { text: '| Zone | Floor plan |\n| Yard | <img:"east yard.svg"{scale=0.5}> |' },
}).class('Ready', '[[https://example.org/schedule Ready <img:seal.png>]]').toJSON();

console.log(JSON.stringify(diagramImageUses(model, { richOnly: true }), null, 2));
