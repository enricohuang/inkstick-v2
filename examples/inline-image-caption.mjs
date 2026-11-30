import { diagram, inlineImage, parseRichText, validate } from '@inkstick/core';

const caption = 'Review [[https://example.org/gate gate <img:"dock map.svg"{scale=0.5}>]]';
const image = inlineImage('<svg viewBox="0 0 12 9"><path d="M1 1h8v6H1z" fill="#305d75"/></svg>');
const model = diagram('class', { textFormat: 'creole', images: { 'dock map.svg': image } })
  .class('Gate', caption).toJSON();
console.log(JSON.stringify({ image: parseRichText(caption).runs.find(run => run.image), valid: validate(model).ok }, null, 2));
