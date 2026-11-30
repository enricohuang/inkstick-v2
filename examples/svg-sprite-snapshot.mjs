import { svgSprite, SvgSpriteSchema } from '@inkstick/core';

const gate = svgSprite(`<svg viewBox="-2 -1 14 10">
  <defs>
    <path id="opening" d="M0 0h9v8H0z"/>
  </defs>
  <use href="#opening" fill="#305d75"/>
</svg>`);

console.log(JSON.stringify(SvgSpriteSchema.parse(gate), null, 2));
