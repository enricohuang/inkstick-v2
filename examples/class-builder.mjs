import { diagram } from '@inkstick/core';

const model = diagram('class')
  .class('Article')
  .class('Entry')
  .inherit('Article', 'Entry', { layout: { direction: 'down', priority: 'normal' } })
  .build();

console.log(JSON.stringify(model, null, 2));
