import { BitmapSpriteSchema, decodeSpriteData, encodeSpriteData } from '@inkstick/core';

const marker = BitmapSpriteSchema.parse({
  kind: 'bitmap',
  width: 3,
  height: 4,
  levels: 4,
  pixels: ['012', '302', '130', '203'],
});

const packed = encodeSpriteData(marker);
const compressed = encodeSpriteData(marker, true);
const restored = decodeSpriteData(marker.width, marker.height, marker.levels, compressed, true);
console.log(JSON.stringify({ packed, compressed, restored }, null, 2));
