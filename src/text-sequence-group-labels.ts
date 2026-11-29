export const sequenceGroupOpener = /^(?<kind>group|partition)(?:\s+(?<heading>.*))?$/di;

/** PlantUML Sequence, “Secondary group label”. A final bracketed field
 * belongs beside the tab. A complete inline link before a later bracket
 * stays in the heading. https://plantuml.com/sequence-diagram */
export function sequenceGroupCaption(source: string) {
  let opener = source.endsWith(']') ? source.indexOf('[') : -1;
  while (opener >= 0 && source.startsWith('[[', opener)) {
    const linkEnd = source.indexOf(']]', opener + 2);
    if (linkEnd < 0) break;
    const remaining = source.indexOf('[', linkEnd + 2);
    if (remaining < 0) break;
    opener = remaining;
  }
  if (opener < 0) return { label: source || 'group' };
  return { label: source.slice(0, opener).trimEnd(), secondary: source.slice(opener + 1, -1), opener };
}
