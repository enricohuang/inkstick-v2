import type { DiagramNode, NodeStereotype, Spot } from './model.js';
import type { SourceLocation } from './diagnostics.js';
import type { SourceMap } from './text-source.js';
import { sourceAngleCaption } from './text-stereotype-caption.js';
import { readSpotPrefix } from './text-spot-prefix.js';
import { normalizeColor } from './colors.js';

export interface ClassifierLabel {
  label: NodeStereotype;
  angleLabel: NodeStereotype;
  offset: number;
  contentOffset: number;
}

export interface ClassifierLabels {
  groups: ClassifierLabel[];
  end: number;
  groupCount: number;
  firstContent?: number;
  spot?: { marker: Spot; offset: number };
  issue?: never;
}

/** PlantUML Class Diagram “Notes and stereotypes” documents angle
 * groups. Native 1.2026.8 retains adjacent groups in order and removes
 * one optional padding space at either boundary of each label.
 * These fields carry display labels under UML 2.5.1 §12.3.4 Profile notation.
 * https://plantuml.com/class-diagram
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function readClassifierLabels(source: string, start: number, objectView: boolean):
  ClassifierLabels | { issue: { offset: number; message: string; hint?: string; unsupported?: boolean } } {
  const groups: ClassifierLabel[] = [];
  let end = start, groupCount = 0;
  let firstContent: number | undefined;
  let spot: ClassifierLabels['spot'];
  for (;;) {
    const offset = source.length - source.slice(end).trimStart().length;
    if (!source.startsWith('<<', offset)) break;
    if (source.startsWith('<<<', offset)) {
      return { issue: { offset, message: 'A triple angle group has a separate selector role.', unsupported: true } };
    }
    const close = source.indexOf('>>', offset + 2);
    if (close < 0) return { issue: { offset, message: 'Unclosed classifier stereotype group.' } };
    const authored = source.slice(offset + 2, close);
    const closing = /^>+/.exec(source.slice(close))![0].length;
    const extra = closing > 2;
    const contentOffset = offset + 2 + authored.length - authored.trimStart().length;
    firstContent ??= contentOffset;
    groupCount++;
    end = close + closing;
    const prefix = objectView ? undefined : readSpotPrefix(authored);
    if (prefix) {
      const color = normalizeColor(prefix.color);
      if (!color) return { issue: {
        offset: offset + 2 + prefix.colorStart, message: 'Unknown classifier spot color.',
        hint: 'Use a CSS named color or six-digit RGB hex color.',
      } };
      // Each authored suffix keeps its own caption. A later spot
      // replaces only the glyph, including when it has no caption.
      spot = { marker: { label: prefix.label, color }, offset: contentOffset };
      const raw = prefix.suffix.replace(/^,/, '');
      const name = raw.trim();
      if (name) {
        const caption = raw.replace(/^ | $/g, '');
        groups.push({
          label: caption === name ? name : { name, label: caption },
          angleLabel: raw === name ? name : { name, label: raw },
          offset, contentOffset,
        });
      }
      continue;
    }
    const content = authored + (extra ? '>' : '');
    const name = content.replace(/^ | $/g, '');
    const innerAngle = /[<>]/.test(authored);
    const angleLabel = sourceAngleCaption(name, content, innerAngle || extra) ?? (name || { name });
    let label: NodeStereotype = name ||
      (objectView ? { name } : authored ? { name, label: ' ' } : { name, delimiters: 'angle' });
    if (!objectView) {
      // Classifier captions can contain a literal angle expression.
      // A lone surplus closer follows the ordinary guillemet caption.
      if (innerAngle || (extra && !authored)) label = angleLabel;
      else if (extra) {
        const caption = authored.replace(/^ | $/g, '') || ' ';
        label = { name, label: `«${caption}»>`, delimiters: 'none' };
      }
    }
    groups.push({ label, angleLabel, offset, contentOffset });
  }
  const only = groupCount === 1 ? groups[0] : undefined;
  if (only && end === only.offset + 4 && source.startsWith('<<>>', only.offset)) {
    return { issue: { offset: only.offset, message: 'A single classifier stereotype group is empty.' } };
  }
  return { groups, end, groupCount, firstContent, spot };
}

/** Apply the last declaration's labels at the classifier's final index.
 * In angle mode a separate caption can turn a scalar tag into an
 * ordered entry. Its fields point at the first content character. */
export function applyClassifierLabels(
  node: DiagramNode, index: number, parsed: ClassifierLabels, location: SourceLocation, map: SourceMap, angle = false,
): void {
  const key = `nodes.${index}`;
  delete map[`${key}.stereotype`];
  delete map[`${key}.stereotypes`];
  node.stereotypes?.forEach((_, index) => {
    const entry = `${key}.stereotypes.${index}`;
    for (const suffix of ['', '.name', '.label', '.delimiters']) delete map[entry + suffix];
  });
  delete node.stereotype;
  delete node.stereotypes;
  const { groups, spot, groupCount, firstContent } = parsed;
  if (spot && ['class', 'interface', 'enumeration', 'datatype', 'association-class', 'stereotype', 'metaclass'].includes(node.kind)) {
    node.spot = spot.marker;
    map[`${key}.spot`] = { ...location, column: location.column + spot.offset };
  }
  const spotContext = node.spot !== undefined;
  const labels = groups.map(group => angle ? group.angleLabel : group.label);
  if (!labels.length) {
    // A spot-only Interface/Datatype box leaves the caption slot empty.
    if (spot && !node.classifierNotation && ['interface', 'enumeration', 'datatype'].includes(node.kind)) node.stereotype = '';
    return;
  }
  const at = (index: number) => {
    const group = groups[index]!;
    // Component source identifies the first caption character. Class
    // source normally identifies the opening delimiter of the group.
    const contentOrigin = angle || spotContext || node.kind === 'component';
    return { ...location, column: location.column + (contentOrigin ? group.contentOffset : group.offset) };
  };
  const first = labels[0]!;
  if (groupCount === 1 && labels.length === 1 && typeof first === 'string') {
    node.stereotype = first;
    map[`${key}.stereotype`] = at(0);
    return;
  }
  node.stereotypes = labels;
  if (spotContext && firstContent !== undefined) map[`${key}.stereotypes`] = { ...location, column: location.column + firstContent };
  else if (angle) map[`${key}.stereotypes`] = at(0);
  for (const [index, label] of labels.entries()) {
    const path = `${key}.stereotypes.${index}`;
    const origin = at(index);
    map[path] = origin;
    if ((!angle && !spotContext) || typeof label === 'string') continue;
    map[path + '.name'] = origin;
    if (label.label !== undefined) map[path + '.label'] = origin;
    if (label.delimiters !== undefined) map[path + '.delimiters'] = origin;
  }
}
