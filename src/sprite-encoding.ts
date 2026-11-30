import { Resvg } from '@resvg/resvg-js';
import { inlineImage, rasterImageFrame } from './images.js';
import { BitmapSpriteSchema, encodeSpriteData, maxSpriteDimension, maxSpritePixels, type BitmapSprite } from './sprites.js';

function grayLevel(pixels: Uint8Array, offset: number, levels: BitmapSprite['levels']): string {
  const alpha = pixels[offset + 3]!;
  // Resvg exposes premultiplied RGBA. Restore source channels before
  // computing luma so semitransparent paint keeps its intended shade.
  // A fully transparent input contributes the black sprite level.
  // https://github.com/thx/resvg-js
  const channel = (color: number) => alpha === 0 ? 0
    : Math.min(255, Math.round(pixels[offset + color]! * 255 / alpha));
  const luma = (299 * channel(0) + 587 * channel(1) + 114 * channel(2)) / 1000;
  return Math.min(levels - 1, Math.floor((255 - luma) * levels / 256)).toString(16).toUpperCase();
}

/** PlantUML Sprites, “Encoding Sprite”. The encoder turns the first
 * decoded image frame into rows of the requested gray depth.
 * https://plantuml.com/sprite */
export function imageToSprite(input: Uint8Array | string, levels: BitmapSprite['levels'] = 16): BitmapSprite {
  if (levels !== 4 && levels !== 8 && levels !== 16) throw new RangeError('Sprite encoding requires 4,8 or16 gray levels.');
  const image = inlineImage(input);
  const { width, height } = image;
  if (Math.max(width, height) > maxSpriteDimension || width * height > maxSpritePixels)
    throw new RangeError('Sprite image exceeds1024 pixels per side or1000000 total pixels.');
  const scene = image.kind === 'raster' ? rasterImageFrame(image, image.data)
    : `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${image.svg}</svg>`;
  const { pixels } = new Resvg(scene, { font: { loadSystemFonts: false } }).render();
  const rows = Array.from({ length: height }, (_, row) =>
    Array.from({ length: width }, (_, column) => grayLevel(pixels, (row * width + column) * 4, levels)).join(''));
  return BitmapSpriteSchema.parse({ kind: 'bitmap', width, height, levels, pixels: rows });
}

/** PlantUML Sprites, “Defining and using sprites” and “Encoding Sprite”.
 * Plain declarations retain row breaks. The z suffix carries one token.
 * https://plantuml.com/sprite */
export function spriteSource(sprite: BitmapSprite, options: { name?: string; compressed?: boolean } = {}): string {
  const value = BitmapSpriteSchema.parse(sprite);
  const name = options.name ?? 'image';
  if (name.length > 8000 || !/^[\p{L}\p{N}_-]+$/u.test(name))
    throw new RangeError('Sprite names use1–8000 letters,numbers,underscore or hyphen.');
  const { compressed } = options;
  const dimensions = `${value.width}x${value.height}/${value.levels}${compressed ? 'z' : ''}`;
  const rows = encodeSpriteData(value, compressed);
  const header = `sprite $${name} [${dimensions}]`;
  return compressed ? `${header} ${rows.join('')}\n` : `${header} {\n${rows.join('\n')}\n}\n`;
}
