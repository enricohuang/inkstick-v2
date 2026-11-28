import { deflateRawSync, deflateSync, inflateRawSync, inflateSync } from 'node:zlib';
import { checkMetadataSize, decodeMetadataUtf8, ImageMetadataError, maxMetadataBytes } from './image-errors.js';

export const plantUmlSourceEncodings = ['deflate', 'zlib', 'hex'] as const;
export type PlantUmlSourceEncoding = typeof plantUmlSourceEncodings[number];

const base64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const plantUml = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz-_';

function codecError(code: 'metadata-malformed' | 'metadata-unsupported', message: string): never {
  throw new ImageMetadataError(code, message, 'Use a PlantUML Deflate, ~0 Deflate, ~1 zlib or ~h hex source token.');
}

/**
 * PlantUML Text Encoding, “Principle” and “Simple HEX format”.
 * https://plantuml.com/text-encoding
 * Each final padding position uses a zero six-bit group. The Deflate end
 * marker lets the reader ignore those final groups after decompression.
 */
export function encodePlantUmlSource(source: string, encoding: PlantUmlSourceEncoding = 'deflate'): string {
  checkMetadataSize(Buffer.byteLength(source), maxMetadataBytes, 'Source');
  const bytes = Buffer.from(source);
  if (encoding === 'hex') return '~h' + bytes.toString('hex');
  if (encoding !== 'zlib' && encoding !== 'deflate')
    return codecError('metadata-unsupported', `Unknown PlantUML source encoding "${encoding}".`);
  const compressed = encoding === 'zlib' ? deflateSync(bytes) : deflateRawSync(bytes);
  const letters = compressed.toString('base64').replace(/./g, letter =>
    plantUml[letter === '=' ? 0 : base64.indexOf(letter)]!);
  return encoding === 'zlib' ? '~1' + letters : letters;
}

export function inflateMetadata(bytes: Buffer, wrapped: boolean): Buffer {
  checkMetadataSize(bytes.length, maxMetadataBytes * 2, 'Compressed metadata');
  try {
    return (wrapped ? inflateSync : inflateRawSync)(bytes, { maxOutputLength: maxMetadataBytes });
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ERR_BUFFER_TOO_LARGE')
      throw new ImageMetadataError('metadata-limit', `Expanded metadata exceeds ${maxMetadataBytes} bytes.`,
        'Use metadata with a smaller decompressed payload.');
    return codecError('metadata-malformed', 'Source metadata contains an invalid compressed stream.');
  }
}

/** RFC 1950 §2.2: CM is Deflate, CINFO is at most 7, and the header is divisible by 31. */
function hasZlibHeader(bytes: Buffer): boolean {
  if (bytes.length < 2) return false;
  const header = bytes.readUInt16BE(0);
  return (header & 0x8f00) === 0x0800 && header % 31 === 0;
}

export function decodePlantUmlSource(token: string): string {
  checkMetadataSize(token.length, maxMetadataBytes * 2 + 2, 'Encoded source');
  if (token.startsWith('~h')) {
    const hex = token.slice(2);
    if (hex.length % 2 !== 0 || /[^0-9a-f]/i.test(hex))
      return codecError('metadata-malformed', 'Hex source requires pairs of hexadecimal digits.');
    return decodeMetadataUtf8(Buffer.from(hex, 'hex'));
  }

  // PlantUML's legacy server diagnostic documents ~1.
  // https://www.plantuml.com/plantuml/uml/ENCODED_STRING
  const prefix = token.startsWith('~') ? token.slice(0, 2) : '';
  if (prefix && prefix !== '~0' && prefix !== '~1')
    return codecError('metadata-unsupported', `PlantUML source prefix "${prefix}" is not implemented.`);
  const body = token.slice(prefix.length);
  if (!body || body.length % 4 === 1 || /[^0-9A-Za-z_-]/.test(body))
    return codecError('metadata-malformed', 'PlantUML source token contains invalid characters or length.');
  const bytes = Buffer.from(body.replace(/./g, letter => base64[plantUml.indexOf(letter)]!), 'base64');
  if (prefix === '~1') return decodeMetadataUtf8(inflateMetadata(bytes, true));
  try {
    // Raw Deflate follows RFC 1951 §3.2.
    return decodeMetadataUtf8(inflateMetadata(bytes, false));
  } catch (error) {
    // A valid raw stream can begin with a zlib-looking header. Only retry
    // an unprefixed malformed stream once, and leave any limit failure intact.
    if (prefix || !(error instanceof ImageMetadataError) || error.code !== 'metadata-malformed' || !hasZlibHeader(bytes))
      throw error;
    return decodeMetadataUtf8(inflateMetadata(bytes, true));
  }
}
