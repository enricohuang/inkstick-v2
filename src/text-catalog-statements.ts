import { sourceEnvelopeMarker } from './source-wrappers.js';

export const sourceCatalogCommand = /^(?:emoji|listopeniconic|help|stdlib|listsprites?|listfonts|colors)(?=\s|$)/i;

export function* sourceCatalogStatements(lines: readonly string[]) {
  for (const [index, raw] of lines.entries()) {
    const text = raw.trim();
    if (!text || text.startsWith("'") || sourceEnvelopeMarker(text)) continue;
    yield { text, location: { line: index + 1, column: raw.length - raw.trimStart().length + 1 } };
  }
}
