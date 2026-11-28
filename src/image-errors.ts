import type { Diagnostic } from './diagnostics.js';

export type ImageMetadataErrorCode =
  'metadata-malformed' | 'metadata-unsupported' | 'metadata-limit' | 'metadata-missing';

/** The code and hint are stable across passive source and image operations. */
export class ImageMetadataError extends Error {
  constructor(readonly code: ImageMetadataErrorCode, message: string, readonly hint: string) {
    super(message);
    this.name = 'ImageMetadataError';
  }
}

export function imageMetadataDiagnostic(error: unknown, path: string): Diagnostic {
  return {
    severity: 'error', path, code: error instanceof ImageMetadataError ? error.code : 'metadata-malformed',
    message: error instanceof Error ? error.message : String(error),
    ...(error instanceof ImageMetadataError && { hint: error.hint }),
  };
}

export const maxMetadataBytes = 8_000_000;

export function checkMetadataSize(length: number, maximum: number, subject: string): void {
  if (length > maximum)
    throw new ImageMetadataError('metadata-limit', `${subject} exceeds ${maximum} bytes.`,
      `Use a smaller ${subject.toLowerCase()}.`);
}

const utf8 = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

export function decodeMetadataUtf8(bytes: Uint8Array): string {
  try {
    return utf8.decode(bytes);
  } catch {
    throw new ImageMetadataError('metadata-malformed', 'Source metadata contains invalid UTF-8.',
      'Supply UTF-8 source.');
  }
}
