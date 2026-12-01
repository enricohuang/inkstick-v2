import { DiagramError } from '../diagnostics.js';

export const pngPresentations = ['standard', 'braille'] as const;
export type PngPresentation = typeof pngPresentations[number];

export function resolvePngPresentation(value: unknown): PngPresentation {
  if (value === undefined || value === 'standard') return 'standard';
  if (value === 'braille') return value;
  throw new DiagramError([{
    severity: 'error',
    code: 'export-presentation',
    path: 'pngPresentation',
    message: 'Unknown PNG presentation.',
    hint: 'Use standard or braille. The braille presentation uses fixed dot metrics.',
  }]);
}
