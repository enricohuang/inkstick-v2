import { crc32 } from './checksums.js';
import { ImageMetadataError } from './image-errors.js';

export const pngSignature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

export interface PngChunk {
  type: string;
  data: Buffer;
  bytes: Buffer;
}

function badChunk(message: string): never {
  throw new ImageMetadataError('metadata-malformed', message, 'Supply a complete PNG with intact chunk lengths and CRCs.');
}

/** Validate PNG Third Edition §§5.2–5.6 framing without decoding image pixels.
 * https://www.w3.org/TR/png-3/#Datastream */
export function* readPngChunks(png: Buffer): Generator<PngChunk> {
  if (!png.subarray(0, pngSignature.length).equals(pngSignature)) badChunk('Input does not have a PNG signature.');
  let offset = pngSignature.length;
  let ended = false, pixels = false, chunks = 0;
  while (offset < png.length) {
    if (++chunks > 100_000)
      throw new ImageMetadataError('metadata-limit', 'PNG has more than 100000 chunks.', 'Use an image with fewer chunks.');
    if (ended || png.length - offset < 12) badChunk('PNG contains trailing or truncated chunk data.');
    const length = png.readUInt32BE(offset);
    const end = offset + 12 + length;
    const type = png.toString('latin1', offset + 4, offset + 8);
    if (length > 0x7fffffff || end > png.length || !/^[A-Za-z]{4}$/.test(type))
      badChunk('PNG chunk length or type is invalid.');
    if (crc32(png.subarray(offset + 4, end - 4)) !== png.readUInt32BE(end - 4))
      badChunk(`PNG ${type} chunk has an invalid CRC.`);
    if (chunks === 1 ? type !== 'IHDR' || length !== 13 : type === 'IHDR')
      badChunk('PNG requires one leading 13-byte IHDR chunk.');
    pixels ||= type === 'IDAT';
    if (type === 'IEND') {
      if (length !== 0 || !pixels) badChunk('PNG requires image data and an empty IEND chunk.');
      ended = true;
    }
    yield { type, data: png.subarray(offset + 8, end - 4), bytes: png.subarray(offset, end) };
    offset = end;
  }
  if (!ended) badChunk('PNG is missing its final IEND chunk.');
}

export function pngChunk(type: string, data: Uint8Array): Buffer {
  if (!/^[A-Za-z]{4}$/.test(type)) throw new RangeError('A PNG chunk type must contain four ASCII letters.');
  const chunk = Buffer.alloc(data.byteLength + 12);
  chunk.writeUInt32BE(data.byteLength);
  chunk.write(type, 4, 'ascii');
  chunk.set(data, 8);
  chunk.writeUInt32BE(crc32(chunk.subarray(4, data.byteLength + 8)), data.byteLength + 8);
  return chunk;
}

/** PNG Third Edition §11.3.3.4. Passive notices use uncompressed UTF-8
 * with empty language and translated-keyword fields. Write all notices
 * in one pass before the first IDAT and preserve the existing chunks.
 * https://www.w3.org/TR/2025/REC-png-3-20250624/#11iTXt */
export function withPngInternationalText(png: Buffer, fields: readonly [keyword: string, text: string][]): Buffer {
  if (!fields.length) return png;
  const notices = fields.map(([keyword, text]) => pngChunk('iTXt', Buffer.concat([
    Buffer.from(keyword + '\0\0\0\0\0', 'latin1'), Buffer.from(text, 'utf8'),
  ])));
  const parts: Buffer[] = [pngSignature];
  let inserted = false;
  for (const chunk of readPngChunks(png)) {
    if (!inserted && chunk.type === 'IDAT') {
      parts.push(...notices);
      inserted = true;
    }
    parts.push(chunk.bytes);
  }
  return Buffer.concat(parts);
}
