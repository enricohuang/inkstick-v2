import { ViewSelectorSchema } from './model.js';

export function sourceTagName(token: string): string | undefined {
  const value = token.slice(1);
  return token.startsWith('$') && ViewSelectorSchema.safeParse({ kind: 'tag', value }).success ? value : undefined;
}

/** PlantUML Class “Hide, Remove or Restore tagged element or wildcard”
 * puts tags on each declaration. Blank only tag tokens in the metadata,
 * keeping the physical positions of adjacent stereotype groups and braces.
 * https://plantuml.com/class-diagram#hide-remove-or-restore-tagged-element-or-wildcard */
export function readDeclarationTags(text: string, start: number) {
  const tags = new Map<string, number>();
  let masked = text;
  let cursor = start;
  while (cursor < text.length) {
    if (/\s/.test(text[cursor]!)) {
      cursor++;
      continue;
    }
    if (text.startsWith('<<', cursor)) {
      const bracket = text.startsWith('<<<', cursor) ? '>>>' : '>>';
      const end = text.indexOf(bracket, cursor + bracket.length);
      if (end < 0) break;
      cursor = end + bracket.length;
      continue;
    }
    if (text[cursor] !== '$') break;
    const token = /^[^\s<{]+/.exec(text.slice(cursor))?.[0] ?? '$';
    const tag = sourceTagName(token);
    if (!tag) return { issue: { offset: cursor, message: 'Invalid element tag.',
      hint: 'Use $tag with letters, digits, underscores, dots, colons or hyphens.' } };
    tags.set(tag, cursor);
    const end = cursor + token.length;
    masked = masked.slice(0, cursor) + ' '.repeat(token.length) + masked.slice(end);
    cursor = end;
  }
  return { text: masked, tags };
}
