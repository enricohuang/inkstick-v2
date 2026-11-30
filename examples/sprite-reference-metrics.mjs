import { decodeSpriteData, spriteFootprint, spritePixelPaint, spriteReference, svgSprite } from '@inkstick/core';

const bitmap = decodeSpriteData(7, 5, 16, ['0008000', '046C640', '18CFC81', '046C640', '0008000']);
const vector = svgSprite('<svg viewBox="-1 -1 7 5"><path d="M0 0h5v3z"/></svg>');
const reference = spriteReference('$mark{scale=0.25,color=#42658280}');

console.log(JSON.stringify({
  reference,
  bitmap: spriteFootprint(bitmap, reference, 19.5),
  vector: spriteFootprint(vector, reference, 19.5),
  paints: [0, 2, 15].map(level => spritePixelPaint(level, 16, reference.color)),
}, null, 2));
