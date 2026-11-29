import { colorHex } from './colors.js';
import type { Spot, Stereotype } from './model.js';

export interface ParticipantStereotype {
  label: Stereotype;
  angleLabel?: Stereotype;
  column: number;
}

export function participantStereotypeLabels(groups: readonly ParticipantStereotype[], angle: boolean): Stereotype[] {
  return groups.map(group => angle ? group.angleLabel ?? group.label : group.label);
}

function angleDisplay(name: string, authored: string, extraAngle: boolean): Stereotype | undefined {
  // Preserve the authored closing angle run without wrapping it a
  // second time. Other angle labels retain the spelling inside << >>.
  if (extraAngle) return { name, label: `<<${authored}>>>`, delimiters: 'none' };
  return name === authored ? undefined : { name, label: authored };
}

interface ParticipantSpot {
  marker: Spot;
  column: number;
}

interface StereotypeIssue {
  column: number;
  endColumn?: number;
  message: string;
  hint: string;
}

/** PlantUML Sequence, “Stereotypes and Spots”. Read the groups before
 * order and the owner URL so links in the label stay part of its text.
 * Native 1.2026.8 retains repeated labels and trims one padding space at
 * each edge. See also UML 2.5.1 §12.3.4 for profile display notation.
 * https://plantuml.com/sequence-diagram */
export function readParticipantStereotypes(line: string, start: number):
  { end: number; groups: ParticipantStereotype[]; spot?: ParticipantSpot } | StereotypeIssue {
  const groups: ParticipantStereotype[] = [];
  let end = start, groupCount = 0;
  let emptyColumn: number | undefined;
  let spot: ParticipantSpot | undefined;
  for (;;) {
    const column = line.length - line.slice(end).trimStart().length;
    const opening = /^<{2,}/.exec(line.slice(column));
    if (!opening) break;
    const content = column + opening[0].length;
    const close = line.indexOf('>>', content);
    if (close < 0) return {
      column, endColumn: line.length,
      message: 'Unclosed participant stereotype.', hint: 'Close the stereotype with >>.',
    };
    const closing = /^>+/.exec(line.slice(close))![0].length;
    end = close + closing;
    groupCount++;
    // Triple-angle groups carry a selector spelling with no visible label.
    if (opening[0].length > 2) continue;
    const authored = line.slice(content, close);
    if (!authored && closing === 2) emptyColumn = column;
    const trailingAngle = closing > 2 ? '>' : '';
    // Parenthesized caption text also occurs in ordinary stereotypes.
    // Only the documented color token shapes introduce a spot.
    const prefix = /^\s*\((\S)\s*,\s*([a-zA-Z0-9_]+|#[a-fA-F0-9]{6})\s*\)(.*)$/du.exec(authored);
    if (prefix) {
      const color = colorHex(prefix[2]!);
      if (!color) return {
        column: content + prefix.indices![2]![0], endColumn: content + prefix.indices![2]![1],
        message: 'Unknown participant spot color.', hint: 'Use a CSS named color or six-digit RGB hex color.',
      };
      // A later spot replaces the circle. Captions and their source
      // locations stay in group order, including captions from earlier spots.
      spot = { marker: { label: prefix[1]!, color }, column };
      const caption = prefix[3]!;
      const label = (caption + trailingAngle).replace(/^ | $/g, '');
      const name = label.trim();
      if (name) groups.push({
        label: label === name ? name : { name, label },
        angleLabel: angleDisplay(name, caption, Boolean(trailingAngle)), column,
      });
    } else {
      const name = (authored + trailingAngle).replace(/^ | $/g, '');
      groups.push({
        label: name || { name }, angleLabel: angleDisplay(name, authored, Boolean(trailingAngle)), column,
      });
    }
  }
  if (groupCount === 1 && emptyColumn !== undefined) return {
    column: emptyColumn, message: 'A standalone empty participant stereotype is malformed.',
    hint: 'Omit <<>> or use <<name>>; empty groups are accepted within a group list.',
  };
  return { end, groups, spot };
}
