import { Resvg } from '@resvg/resvg-js';
import { z } from 'zod';
import { pngSignature, readPngChunks } from './png-chunks.js';
import { SvgSpriteSchema, svgSprite } from './svg-sprites.js';

export const maxInlineImageBytes = 4_000_000;
export const maxInlineImagePixels = 16_000_000;
export const maxInlineImages = 256;
export const maxInlineImageTotalBytes = 16_000_000;
const maxRasterSide = 8192;
const maxEncodedImage = Math.ceil(maxInlineImageBytes / 3) * 4;
const rasterMediaTypes = ['image/png', 'image/jpeg', 'image/gif'] as const;
const frameMarkers = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf]);
export type RasterMediaType = typeof rasterMediaTypes[number];

export class InlineImageError extends Error {
  constructor(message: string, readonly unsupported = false) { super(message); }
}

type ImageDimensions = { width: number; height: number; mediaType: RasterMediaType };

export function rasterImageFrame({ width, height, mediaType }: ImageDimensions, data: string): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">` +
    `<image width="${width}" height="${height}" href="data:${mediaType};base64,${data}"/></svg>`;
}

/** ITU-T T.81 (09/92), Annex B §§B.1 and B.2.2. JPEG marker
 * segments precede compressed scan data. Read the frame dimensions
 * while stepping over the length of each preceding segment.
 * https://www.w3.org/Graphics/JPEG/itu-t81.pdf */
function jpegDimensions(bytes: Buffer): ImageDimensions {
  for (let cursor = 2; cursor + 4 <= bytes.length;) {
    if (bytes[cursor] !== 0xff) throw new InlineImageError('Malformed JPEG marker framing.');
    while (bytes[cursor] === 0xff) cursor++;
    const marker = bytes[cursor++];
    if (marker === 0xd9 || marker === 0xda || cursor + 2 > bytes.length) break;
    if (marker === 0x01 || marker !== undefined && marker >= 0xd0 && marker <= 0xd7) continue;
    const length = bytes.readUInt16BE(cursor);
    if (length < 2 || cursor + length > bytes.length) throw new InlineImageError('Truncated JPEG segment.');
    if (marker !== undefined && frameMarkers.has(marker)) {
      if (length < 8) throw new InlineImageError('Truncated JPEG frame.');
      return { mediaType: 'image/jpeg', height: bytes.readUInt16BE(cursor + 3), width: bytes.readUInt16BE(cursor + 5) };
    }
    cursor += length;
  }
  throw new InlineImageError('JPEG has no supported image frame.');
}

function rasterDimensions(bytes: Buffer): ImageDimensions {
  if (bytes.subarray(0, pngSignature.length).equals(pngSignature)) {
    // PNG Third Edition §11.2.1 puts unsigned dimensions in the first
    // IHDR. Validate all chunk framing and checksums before decoding.
    // https://www.w3.org/TR/2025/REC-png-3-20250624/#11IHDR
    try { for (const _chunk of readPngChunks(bytes)) { /* Check complete framing. */ } }
    catch (error) { throw new InlineImageError(error instanceof Error ? error.message : String(error)); }
    return { mediaType: 'image/png', width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) };
  }
  if (bytes.length >= 14 && /^GIF8[79]a$/.test(bytes.toString('ascii', 0, 6))) {
    // GIF89a §§17–18 places logical screen extents after the signature.
    // https://www.w3.org/Graphics/GIF/spec-gif89a.txt
    return { mediaType: 'image/gif', width: bytes.readUInt16LE(6), height: bytes.readUInt16LE(8) };
  }
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return jpegDimensions(bytes);
  throw new InlineImageError('Image format is not supported. Supply PNG, JPEG, GIF or static SVG.', true);
}

/** RFC 4648 §§3.5 and 4 describe the canonical padded Base64 encoding.
 * Re-encode so ignored padding bits cannot create alternate snapshots.
 * https://www.rfc-editor.org/rfc/rfc4648#section-3.5 */
function imageBase64(data: string, issue: string): Buffer {
  if (data.length % 4 !== 0 || !/^[A-Za-z0-9+/]*={0,2}$/.test(data)) throw new InlineImageError(issue);
  const bytes = Buffer.from(data, 'base64');
  if (bytes.toString('base64') !== data) throw new InlineImageError(issue);
  return bytes;
}

const verifiedRasters = new Map<string, ImageDimensions>();
function inspectRaster(data: string): ImageDimensions {
  const known = verifiedRasters.get(data);
  if (known) return known;
  if (data.length > maxEncodedImage) throw new InlineImageError('Inline image exceeds 4000000 decoded bytes.', true);
  if (!data) throw new InlineImageError('Image data must be canonical Base64.');
  const bytes = imageBase64(data, 'Image data must be canonical Base64.');
  if (bytes.length > maxInlineImageBytes) throw new InlineImageError('Inline image exceeds 4000000 decoded bytes.', true);
  const dimensions = rasterDimensions(bytes);
  const { width, height } = dimensions;
  if (width < 1 || height < 1) throw new InlineImageError('Image dimensions must be positive.');
  if (width > maxRasterSide || height > maxRasterSide || width * height > maxInlineImagePixels)
    throw new InlineImageError('Image exceeds 8192 pixels per side or 16 million decoded pixels.', true);

  // Resvg validates the raster payload after the format-specific bounds.
  // The image source is the checked in-memory bytes with a fixed MIME type.
  // https://github.com/thx/resvg-js
  const svg = new Resvg(rasterImageFrame(dimensions, data), { font: { loadSystemFonts: false } }).toString();
  if (!svg.includes('<image')) throw new InlineImageError('Image pixels cannot be decoded.');
  if (verifiedRasters.size >= 16) verifiedRasters.delete(verifiedRasters.keys().next().value!);
  verifiedRasters.set(data, dimensions);
  return dimensions;
}

export const RasterImageSchema = z.strictObject({
  kind: z.literal('raster'), mediaType: z.enum(rasterMediaTypes),
  width: z.number().int().positive().max(maxRasterSide), height: z.number().int().positive().max(maxRasterSide),
  data: z.string().min(1).max(maxEncodedImage),
}).superRefine((image, context) => {
  try {
    const dimensions = inspectRaster(image.data);
    if (dimensions.width !== image.width || dimensions.height !== image.height || dimensions.mediaType !== image.mediaType)
      throw new InlineImageError('Declared image dimensions and media type must match its decoded bytes.');
  } catch (error) {
    context.addIssue({ code: 'custom', path: ['data'], message: error instanceof Error ? error.message : String(error) });
  }
}).meta({ id: 'RasterImage' });
export type RasterImage = z.infer<typeof RasterImageSchema>;

export const InlineImageSchema = z.discriminatedUnion('kind', [RasterImageSchema, SvgSpriteSchema]).meta({ id: 'InlineImage' });
export type InlineImage = z.infer<typeof InlineImageSchema>;

export const ImagesSchema = z.record(z.string().min(1).max(8_000), InlineImageSchema).superRefine((images, context) => {
  const values = Object.values(images);
  if (values.length > maxInlineImages) context.addIssue({ code: 'custom', message: 'A diagram is limited to 256 inline images.' });
  let bytes = 0;
  let pixels = 0;
  for (const image of values) {
    bytes += image.kind === 'raster' ? Buffer.byteLength(image.data, 'base64') : Buffer.byteLength(image.svg);
    pixels += image.width * image.height;
  }
  if (bytes > maxInlineImageTotalBytes) context.addIssue({ code: 'custom', message: 'Diagram image resources exceed 16000000 bytes.' });
  if (pixels > maxInlineImagePixels) context.addIssue({ code: 'custom', message: 'Diagram images exceed 16 million total decoded pixels.' });
});
export type Images = z.infer<typeof ImagesSchema>;

/** RFC 2397 §2 describes a data URL as media type plus in-memory bytes.
 * The signature determines the raster type stored in canonical JSON.
 * https://www.rfc-editor.org/rfc/rfc2397#section-2 */
function inlineDataUri(value: string): InlineImage {
  const match = /^data:(image\/(?:png|jpeg|jpg|gif|svg\+xml))(;base64)?,([\s\S]*)$/i.exec(value);
  if (!match) throw new InlineImageError('Image data URI needs PNG, JPEG, GIF or SVG MIME type.', true);
  const [, mime, encoding, data] = match;
  if (data!.length > maxEncodedImage) throw new InlineImageError('Image data URI exceeds the encoded resource budget.', true);
  if (encoding) return inlineImage(imageBase64(data!, 'Image data URI must contain canonical Base64.'));
  if (mime!.toLowerCase() !== 'image/svg+xml') throw new InlineImageError('Raster data URIs require Base64.');
  try { return inlineImage(decodeURIComponent(data!)); }
  catch (error) {
    if (error instanceof InlineImageError) throw error;
    throw new InlineImageError('SVG data URI has malformed percent encoding.');
  }
}

/** Capture an image for deterministic reuse from a byte array or text. */
export function inlineImage(input: Uint8Array | string): InlineImage {
  if (typeof input === 'string') {
    if (input.startsWith('data:')) return inlineDataUri(input);
    try { return svgSprite(input); }
    catch (error) {
      const issue = error as Error & { unsupported?: boolean };
      throw new InlineImageError(issue.message, issue.unsupported);
    }
  }
  if (input.byteLength > maxInlineImageBytes) throw new InlineImageError('Inline image exceeds 4000000 bytes.', true);
  const bytes = Buffer.from(input);
  const text = bytes.toString('utf8');
  if (/^\s*(?:<\?xml[^>]*>\s*)?<svg(?:\s|>)/.test(text)) return inlineImage(text.replace(/^\s*<\?xml[^>]*>\s*/, ''));
  const data = bytes.toString('base64');
  return RasterImageSchema.parse({ kind: 'raster', ...inspectRaster(data), data });
}

export interface ImageReference {
  source: string;
  scale: number;
}

/** PlantUML Creole “Legacy HTML” documents img: and {scale=...}.
 * Preserve the written source key and the case-sensitive tag spelling.
 * https://plantuml.com/creole */
export function imageReference(body: string): ImageReference | undefined {
  let source: string | undefined;
  if (body.startsWith('img:')) source = body.slice(4);
  else {
    const attribute = /^img\s+src=(?:"([^"{}]+)"|([^\s"'{}]+))$/.exec(body);
    source = attribute?.[1] ?? attribute?.[2];
  }
  if (!source) return;
  const suffix = /\{scale=([0-9]+(?:\.[0-9]*)?|\.[0-9]+)\}$/.exec(source);
  if (!suffix && /[{}]/.test(source)) return;
  if (suffix) source = source.slice(0, -suffix[0].length);

  if (source.startsWith('"') && source.endsWith('"')) source = source.slice(1, -1);
  else if (/\s/.test(source)) return;
  if (!source || /[<>\r\n]/.test(source)) return;
  const scale = suffix ? Number(suffix[1]) : 1;
  if (!Number.isFinite(scale) || scale <= 0) throw new InlineImageError('Image scale must be finite and greater than zero.');
  return { source, scale };
}

/** SVG 2 §8.6 preserves fractional viewBox units. Raster captions
 * round their resized viewport to a whole number of pixels per side.
 * https://www.w3.org/TR/SVG2/coords.html#ViewBoxAttribute */
export function imageFootprint(image: InlineImage, reference: ImageReference): { width: number; height: number } {
  const scaled = (extent: number) => image.kind === 'raster'
    ? Math.round(extent * reference.scale) : extent * reference.scale;
  const width = scaled(image.width);
  const height = scaled(image.height);
  if (!Number.isFinite(width) || !Number.isFinite(height) || Math.max(width, height) > maxRasterSide)
    throw new InlineImageError('Inline image footprint exceeds 8192 logical pixels.', true);
  if (reference.scale <= 0 || width <= 0 || height <= 0)
    throw new InlineImageError('Image scale must produce positive dimensions.');
  return { width, height };
}
