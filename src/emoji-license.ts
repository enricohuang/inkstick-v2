import { readFileSync } from 'node:fs';
import { pngChunk, pngSignature, readPngChunks } from './png-chunks.js';

export const emojiAttributionText =
  '[[https://github.com/jdecked/twemoji Twemoji]] · Twitter, Inc. and contributors · ' +
  '[[https://creativecommons.org/licenses/by/4.0/legalcode CC-BY 4.0]]\n' +
  'Artwork: scaled; optional grayscale/tint. https://github.com/jdecked/twemoji';

/** Creative Commons BY 4.0 §3(a) preserves credit, license and
 * modification information with the shared artwork.
 * https://creativecommons.org/licenses/by/4.0/legalcode#s3a */
export const emojiArtifactNotice = [
  'Twemoji artwork',
  'Copyright (c) 2014–2021 Twitter; 2022–present Jason Sofonia & Justine De Caires, and contributors.',
  'https://github.com/jdecked/twemoji/tree/b6b55fef1e8636b540a6d016a4729ca8cdf2e60b',
  'Licensed under Creative Commons Attribution 4.0 International (CC-BY-4.0).',
  'https://creativecommons.org/licenses/by/4.0/legalcode',
  'Inkstick scales the original SVG artwork; authored grayscale or tints modify its colors. No endorsement is implied.',
  '',
  readFileSync(new URL('../third_party/twemoji/LICENSE-GRAPHICS', import.meta.url), 'utf8'),
].join('\n');

export const svgHasEmojiLicense = (svg: string): boolean => svg.includes('data-inkstick-emoji-license="true"');

/** PNG Third Edition §11.3.3.4. Use an uncompressed international-text
 * chunk with empty language and translated-keyword fields. Bitmap
 * viewers can recover the UTF-8 notice independently of source data.
 * https://www.w3.org/TR/2025/REC-png-3-20250624/#11iTXt */
export function withEmojiPngNotice(png: Buffer, svg: string): Buffer {
  if (!svgHasEmojiLicense(svg)) return png;
  const notice = pngChunk('iTXt', Buffer.concat([
    Buffer.from('Copyright\0\0\0\0\0', 'latin1'), Buffer.from(emojiArtifactNotice, 'utf8'),
  ]));
  const parts: Buffer[] = [pngSignature];
  let inserted = false;
  for (const chunk of readPngChunks(png)) {
    if (!inserted && chunk.type === 'IDAT') {
      parts.push(notice);
      inserted = true;
    }
    parts.push(chunk.bytes);
  }
  return Buffer.concat(parts);
}
