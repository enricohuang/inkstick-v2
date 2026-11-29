import type { Stereotype } from '../model.js';

/** PlantUML Sequence, “Stereotypes and Spots”. The diagram chooses
 * default delimiters. An explicit display format travels with its tag.
 * Format the caption before measuring it. https://plantuml.com/sequence-diagram */
export function formatStereotypeLabel(value: Stereotype, fallback: 'guillemet' | 'angle' = 'guillemet'): string {
  const label = typeof value === 'string' ? value : value.label ?? value.name;
  const delimiters = (typeof value === 'string' ? undefined : value.delimiters) ?? fallback;
  if (delimiters === 'none') return label;
  return delimiters === 'angle' ? `<<${label}>>` : `«${label}»`;
}
