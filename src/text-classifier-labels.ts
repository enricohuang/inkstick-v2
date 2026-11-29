import type { DiagramNode, NodeStereotype } from './model.js';
import type { SourceLocation } from './diagnostics.js';
import type { SourceMap } from './text-source.js';
import { sourceAngleCaption } from './text-stereotype-caption.js';

export interface ClassifierLabel {
  label: NodeStereotype;
  angleLabel: NodeStereotype;
  offset: number;
  contentOffset: number;
}

/** PlantUML Class Diagram “Notes and stereotypes” documents angle
 * groups. Native 1.2026.8 retains adjacent groups in order and removes
 * one optional padding space at either boundary of each label.
 * These fields carry display labels under UML 2.5.1 §12.3.4 Profile notation.
 * https://plantuml.com/class-diagram
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function readClassifierLabels(source: string, start: number, objectView: boolean):
  { groups: ClassifierLabel[]; end: number; issue?: never } |
  { issue: { offset: number; message: string; unsupported?: boolean } } {
  const groups: ClassifierLabel[] = [];
  let end = start;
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
    const content = authored + (extra ? '>' : '');
    const name = content.replace(/^ | $/g, '');
    const innerAngle = /[<>]/.test(authored);
    const angleLabel = sourceAngleCaption(name, content, innerAngle || extra) ?? (name || { name });
    end = close + closing;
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
    groups.push({ label, angleLabel, offset, contentOffset: offset + 2 + authored.length - authored.trimStart().length });
  }
  const only = groups.length === 1 ? groups[0] : undefined;
  if (only && end === only.offset + 4 && source.startsWith('<<>>', only.offset)) {
    return { issue: { offset: only.offset, message: 'A single classifier stereotype group is empty.' } };
  }
  return { groups, end };
}

/** Apply the last declaration's labels at the classifier's final index.
 * In angle mode a separate caption can turn a scalar tag into an
 * ordered entry. Its fields point at the first content character. */
export function applyClassifierLabels(
  node: DiagramNode, index: number, groups: readonly ClassifierLabel[], location: SourceLocation, map: SourceMap, angle = false,
): void {
  const key = `nodes.${index}`;
  delete map[`${key}.stereotype`];
  node.stereotypes?.forEach((_, index) => delete map[`${key}.stereotypes.${index}`]);
  delete node.stereotype;
  delete node.stereotypes;
  const labels = groups.map(group => angle ? group.angleLabel : group.label);
  const at = (index: number) => {
    const group = groups[index]!;
    return { ...location, column: location.column + (angle ? group.contentOffset : group.offset) };
  };
  const first = labels[0]!;
  if (labels.length === 1 && typeof first === 'string') {
    node.stereotype = first;
    map[`${key}.stereotype`] = at(0);
    return;
  }
  node.stereotypes = labels;
  if (angle) map[`${key}.stereotypes`] = at(0);
  for (const [index, label] of labels.entries()) {
    const path = `${key}.stereotypes.${index}`;
    const origin = at(index);
    map[path] = origin;
    if (!angle || typeof label === 'string') continue;
    map[path + '.name'] = origin;
    if (label.label !== undefined) map[path + '.label'] = origin;
    if (label.delimiters !== undefined) map[path + '.delimiters'] = origin;
  }
}
