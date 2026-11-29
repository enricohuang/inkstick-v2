import { colorHex } from './colors.js';
import type { Stereotype } from './model.js';

interface ParticipantStereotype {
  label: Stereotype;
  column: number;
}

interface StereotypeIssue {
  column: number;
  message: string;
  hint: string;
  code?: 'text-unsupported';
}

/** PlantUML Sequence, “Stereotypes and Spots”. Read the groups before
 * order and the owner URL so links in the label stay part of its text.
 * Native 1.2026.8 retains repeated labels and trims one padding space at
 * each edge. See also UML 2.5.1 §12.3.4 for profile display notation.
 * https://plantuml.com/sequence-diagram */
export function readParticipantStereotypes(line: string, start: number):
  { end: number; groups: ParticipantStereotype[] } | StereotypeIssue {
  const groups: ParticipantStereotype[] = [];
  let end = start, groupCount = 0;
  let emptyColumn: number | undefined;
  for (;;) {
    const column = line.length - line.slice(end).trimStart().length;
    const opening = /^<{2,}/.exec(line.slice(column));
    if (!opening) break;
    const content = column + opening[0].length;
    const close = line.indexOf('>>', content);
    if (close < 0) return {
      column, message: 'Unclosed participant stereotype.', hint: 'Close the stereotype with >>.',
    };
    const closing = /^>+/.exec(line.slice(close))![0].length;
    end = close + closing;
    groupCount++;
    // Triple-angle groups carry a selector spelling with no visible label.
    if (opening[0].length > 2) continue;
    const authored = line.slice(content, close);
    if (!authored && closing === 2) emptyColumn = column;
    const name = authored.replace(/^ | $/g, '') + (closing > 2 ? '>' : '');
    const spot = /^\(([^,]),\s*([^)]*)\)/.exec(name);
    if (spot && colorHex(spot[2]!.trim())) return {
      column, code: 'text-unsupported', message: 'This participant stereotype requests a spot marker.',
      hint: 'Write a display label with <<name>>.',
    };
    groups.push({ label: name || { name }, column });
  }
  if (groupCount === 1 && emptyColumn !== undefined) return {
    column: emptyColumn, message: 'A standalone empty participant stereotype is malformed.',
    hint: 'Omit <<>> or use <<name>>; empty groups are accepted within a group list.',
  };
  return { end, groups };
}
