import { z } from 'zod';

export const maxTextWidthEntries = 512;

/** XML 1.0 Fifth Edition §2.2 defines the usable Unicode ranges. Width
 * targets and samples each occupy one cell and exclude line/tab controls.
 * https://www.w3.org/TR/xml/#charsets */
function singleLine(value: string): boolean {
  for (const char of value) {
    const code = char.codePointAt(0)!;
    if (!(code >= 0x20 && code <= 0xd7ff || code >= 0xe000 && code <= 0xfffd || code >= 0x10000)) return false;
  }
  return true;
}

export const TextWidthsSchema = z.record(
  z.string().min(1).max(512).refine(singleLine, 'Use printable Unicode text without line or tab controls.'),
  z.string().max(512).refine(singleLine, 'Use a literal, printable width sample.'),
).refine(value => Object.keys(value).length <= maxTextWidthEntries,
  `Use at most ${maxTextWidthEntries} width overrides.`).meta({ id:'TextWidths', maxProperties:maxTextWidthEntries });
export type TextWidths = z.infer<typeof TextWidthsSchema>;

interface Branch { children: Map<string, Branch>; sample?: string }
export interface WidthCell { text: string; sample?: string }
export type WidthMatcher = (text: string) => WidthCell[];

/** PlantUML SVG, “svgSize Pragma”, measures a sample for the displayed
 * character. A trie resolves longer configured sequences first. Measure
 * the sample in the selected font as one literal run to keep it finite.
 * https://plantuml.com/svg */
export function textWidthMatcher(widths: Readonly<TextWidths>): WidthMatcher {
  const root: Branch = { children: new Map() };
  for (const [target, sample] of Object.entries(widths)) {
    let branch = root;
    for (const char of target) {
      let child = branch.children.get(char);
      if (!child) {
        child = { children: new Map() };
        branch.children.set(char, child);
      }
      branch = child;
    }
    branch.sample = sample;
  }
  return value => {
    const at = (index: number) => String.fromCodePoint(value.codePointAt(index)!);
    const cells: WidthCell[] = [];
    let plain = 0, cursor = 0;
    while (cursor < value.length) {
      const start = cursor;
      let branch = root, match: {end:number; sample:string} | undefined;
      for (let limit = start; limit < value.length;) {
        const char = at(limit), child = branch.children.get(char);
        if (!child) break;
        limit += char.length;
        branch = child;
        if (branch.sample !== undefined) match = {end:limit,sample:branch.sample};
      }
      if (match) {
        if (plain < start) cells.push({text:value.slice(plain,start)});
        cells.push({text:value.slice(start,match.end),sample:match.sample});
        cursor = plain = match.end;
      } else cursor += at(start).length;
    }
    if (plain < value.length || !cells.length) cells.push({text:value.slice(plain)});
    return cells;
  };
}
