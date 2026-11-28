import type { NodeStereotype } from './model.js';

interface ClassifierLabel {
  label: NodeStereotype;
  offset: number;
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
    const name = authored.replace(/^ | $/g, '');
    end = close + 2;
    const label = /[<>]/.test(authored) && !objectView ? { name, label: source.slice(offset, end), delimiters: 'none' as const }
      : name || (objectView ? { name } : authored ? { name, label: ' ' } : { name, delimiters: 'angle' as const });
    groups.push({ label, offset });
  }
  const only = groups.length === 1 ? groups[0] : undefined;
  if (only && source.startsWith('<<>>', only.offset)) {
    return { issue: { offset: only.offset, message: 'A single classifier stereotype group is empty.' } };
  }
  return { groups, end };
}
