import { deflateRawSync, inflateRawSync } from 'node:zlib';
import { z } from 'zod';
import { decodePlantUmlSixBit, encodePlantUmlSixBit, plantUmlSixBitAlphabet } from './plantuml-six-bit.js';
import { maxSvgSpriteTotalCharacters, SvgSpriteSchema } from './svg-sprites.js';

export const maxSpriteDimension = 1_024;
export const maxSpritePixels = 1_000_000;
export const maxSprites = 256;

const grayLevels = [4, 8, 16] as const;
const pixelDigits = '0123456789ABCDEF';
const packing = { 4: { rows: 3, bits: 2 }, 8: { rows: 2, bits: 3 }, 16: { rows: 1, bits: 4 } } as const;

export const BitmapSpriteSchema = z.strictObject({
  kind: z.literal('bitmap'),
  width: z.number().int().positive().max(maxSpriteDimension),
  height: z.number().int().positive().max(maxSpriteDimension),
  levels: z.union([z.literal(4), z.literal(8), z.literal(16)]),
  pixels: z.array(z.string().regex(/^[0-9A-F]+$/).max(maxSpriteDimension)).min(1).max(maxSpriteDimension),
}).superRefine((sprite, context) => {
  if (sprite.width * sprite.height > maxSpritePixels)
    context.addIssue({ code: 'custom', message: `A sprite is limited to ${maxSpritePixels} pixels.`, path: ['pixels'] });
  if (sprite.pixels.length !== sprite.height)
    context.addIssue({ code: 'custom', message: 'Sprite row count must equal height.', path: ['pixels'] });
  for (const [index, row] of sprite.pixels.entries()) {
    if (row.length !== sprite.width || Array.from(row).some(digit => Number.parseInt(digit, 16) >= sprite.levels)) {
      context.addIssue({ code: 'custom', path: ['pixels', index],
        message: 'Sprite rows must match width and contain levels from zero through levels - 1.' });
    }
  }
}).meta({ id: 'BitmapSprite' });
export type BitmapSprite = z.infer<typeof BitmapSpriteSchema>;

export const SpriteSchema = z.discriminatedUnion('kind', [BitmapSpriteSchema, SvgSpriteSchema]);
export type Sprite = z.infer<typeof SpriteSchema>;

export const SpritesSchema = z.record(z.string().min(1).max(8_000), SpriteSchema).superRefine((sprites, context) => {
  const resources = Object.values(sprites);
  if (resources.length > maxSprites)
    context.addIssue({ code: 'custom', message: `A diagram is limited to ${maxSprites} sprites.` });
  let pixels = 0;
  let svgCharacters = 0;
  for (const sprite of resources) {
    pixels += sprite.width * sprite.height;
    if (sprite.kind === 'svg') svgCharacters += sprite.svg.length;
  }
  if (pixels > maxSpritePixels)
    context.addIssue({ code: 'custom', message: `Diagram sprites are limited to ${maxSpritePixels} total pixels.` });
  if (svgCharacters > maxSvgSpriteTotalCharacters)
    context.addIssue({ code: 'custom', message: `Diagram SVG sprites are limited to ${maxSvgSpriteTotalCharacters} total characters.` });
});
export type Sprites = z.infer<typeof SpritesSchema>;

/** Follow RFC 1951 §3 for raw Deflate. A compressed sprite stores one
 * byte per pixel. Restore omitted zero groups and bound the output by
 * the declared viewport before converting it into canonical rows.
 * https://www.rfc-editor.org/rfc/rfc1951#section-3 */
function decodeCompressedPixels(rows: readonly string[], pixels: number, levels: number): Buffer {
  const token = rows.join('');
  if (!token || token.length > maxSpritePixels * 2 || !/^[0-9A-Za-z_-]+$/.test(token))
    throw new RangeError('Compressed sprite data must use the custom six-bit alphabet within the sprite byte budget.');
  const padded = token.padEnd(Math.ceil(token.length / 4) * 4, '0');
  let data: Buffer;
  try {
    data = inflateRawSync(Buffer.concat([decodePlantUmlSixBit(padded), Buffer.alloc(2)]), { maxOutputLength: pixels + 1 });
  } catch {
    throw new RangeError('Compressed sprite data is corrupt or exceeds its declared pixel dimensions.');
  }
  if (data.length !== pixels || data.some(level => level >= levels))
    throw new RangeError('Compressed sprite data must contain exactly width × height bytes within the declared gray levels.');
  return data;
}

/** PlantUML Sprites, “Defining and using sprites” and “Encoding Sprite”.
 * A 4-level digit packs three vertical pixels, an 8-level digit packs
 * two, and a hexadecimal 16-level digit stores one. Canonical rows
 * store one uppercase hexadecimal digit per logical pixel at every depth.
 * https://plantuml.com/sprite */
export function decodeSpriteData(width: number, height: number, levels: BitmapSprite['levels'],
  rows: readonly string[], compressed = false): BitmapSprite {
  if (!grayLevels.includes(levels)) throw new RangeError('Sprites support 4, 8 or 16 gray levels.');
  if (!Number.isSafeInteger(width) || !Number.isSafeInteger(height) || width < 1 || height < 1 ||
      width > maxSpriteDimension || height > maxSpriteDimension || width * height > maxSpritePixels) {
    throw new RangeError(`Sprite dimensions must be positive whole numbers through ${maxSpriteDimension}, with at most ${maxSpritePixels} pixels.`);
  }

  const data = compressed ? decodeCompressedPixels(rows, width * height, levels) : undefined;
  const group = packing[levels];
  const pixels = Array.from({ length: height }, (_, y) => {
    let row = '';
    for (let x = 0; x < width; x++) {
      if (data) {
        row += pixelDigits[data[y * width + x]!]!;
        continue;
      }
      const digit = rows[Math.floor(y / group.rows)]?.[x];
      const value = digit === undefined ? 0 : levels === 16 ? Number.parseInt(digit, 16) : plantUmlSixBitAlphabet.indexOf(digit);
      if (!Number.isInteger(value) || value < 0 || value >= 64 || (levels === 16 && value >= 16))
        throw new RangeError('Sprite data contains an invalid pixel character.');
      const shift = (group.rows - 1 - y % group.rows) * group.bits;
      row += pixelDigits[(value >> shift) & (levels - 1)]!;
    }
    return row;
  });
  return BitmapSpriteSchema.parse({ kind: 'bitmap', width, height, levels, pixels });
}

export function encodeSpriteData(sprite: BitmapSprite, compressed = false): string[] {
  const { width, height, levels, pixels } = BitmapSpriteSchema.parse(sprite);
  if (compressed) {
    const bytes = Buffer.from(pixels.join(''), 'ascii').map(digit => Number.parseInt(String.fromCharCode(digit), 16));
    return [encodePlantUmlSixBit(deflateRawSync(bytes)).replace(/0+$/, '')];
  }
  if (levels === 16) return pixels;

  const group = packing[levels];
  return Array.from({ length: Math.ceil(height / group.rows) }, (_, y) => {
    let row = '';
    for (let x = 0; x < width; x++) {
      let value = 0;
      for (let within = 0; within < group.rows; within++) {
        const digit = pixels[y * group.rows + within]?.[x] ?? '0';
        value = (value << group.bits) | Number.parseInt(digit, 16);
      }
      row += plantUmlSixBitAlphabet[value]!;
    }
    return row;
  });
}
