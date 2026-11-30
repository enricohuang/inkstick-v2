import type { Diagnostic } from './diagnostics.js';

/** Decode one complete source under an explicit byte encoding. */
export type SourceDecoder = (bytes: Uint8Array, id: string) => string;

export class SourceDecodingError extends Error {
  readonly diagnostic: Diagnostic;

  constructor(message: string, id?: string) {
    super(message);
    this.name = 'SourceDecodingError';
    this.diagnostic = {
      severity: 'error', code: 'source-encoding', path: '$', message,
      location: { line: 1, column: 1, ...(id && { file: id }) },
      hint: 'Choose the actual source charset with --charset (for example UTF-8, ISO-8859-1 or UTF-16LE), or save the source as UTF-8.',
    };
  }
}

const latin1Names = new Set(['latin1', 'latin-1', 'iso-8859-1', 'iso8859-1']);

/** RFC 2781 §4.3 defaults unqualified UTF-16 to big endian without a
 * byte order mark. Explicit-endian labels follow the selected decoder.
 * https://www.rfc-editor.org/rfc/rfc2781.html#section-4.3 */
function decodeUtf16(bytes: Uint8Array): string {
  const littleEndian = bytes[0] === 0xff && bytes[1] === 0xfe;
  const hasMark = littleEndian || (bytes[0] === 0xfe && bytes[1] === 0xff);
  return new TextDecoder(littleEndian ? 'utf-16le' : 'utf-16be', { fatal: true, ignoreBOM: true })
    .decode(hasMark ? bytes.subarray(2) : bytes);
}

/** WHATWG Encoding §§4.2, 7.2. The web maps ASCII and ISO-8859-1
 * labels to Windows-1252. Keep their literal byte mappings for source
 * files. The default decoder preserves a BOM for the source reader.
 * https://encoding.spec.whatwg.org/#names-and-labels */
export function createSourceDecoder(charset = 'utf-8'): SourceDecoder {
  const name = charset.trim().toLowerCase().replaceAll('_', '-');
  let decode: (bytes: Uint8Array) => string;
  if (latin1Names.has(name)) {
    decode = bytes => Buffer.from(bytes).toString('latin1');
  } else if (name === 'ascii' || name === 'us-ascii') {
    decode = bytes => {
      if (bytes.some(byte => byte > 0x7f)) throw new RangeError('US-ASCII only admits seven-bit source bytes.');
      return Buffer.from(bytes).toString('ascii');
    };
  } else if (name === 'utf-16' || name === 'utf16') {
    decode = decodeUtf16;
  } else {
    let decoder: TextDecoder;
    try {
      decoder = new TextDecoder(name, { fatal: true, ignoreBOM: true });
    } catch {
      throw new SourceDecodingError(`Unknown or unavailable source charset ${JSON.stringify(charset)}.`);
    }
    decode = bytes => decoder.decode(bytes);
  }
  return (bytes, id) => {
    try {
      return decode(bytes);
    } catch {
      throw new SourceDecodingError(`Source bytes are not valid ${charset}.`, id);
    }
  };
}
