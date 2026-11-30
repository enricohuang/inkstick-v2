import { readFileSync } from 'node:fs';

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
