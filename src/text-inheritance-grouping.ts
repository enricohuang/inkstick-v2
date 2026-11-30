import { withSourceContext, type Diagnostic, type SourceLocation } from './diagnostics.js';
import type { DiagramNode, Direction } from './model.js';
import type { SourceMap } from './text-source.js';

type Setting = { value: string; at: SourceLocation };
const classifierParents = new Set<DiagramNode['kind']>(['class', 'interface', 'enumeration', 'datatype', 'association-class']);

/** PlantUML Class, “Grouping inheritance arrow heads”. Whole numbers
 * set a threshold and one disables sharing. The pinned MIT 1.2026.8
 * reader reads only the final global value in Class and Object source.
 * https://plantuml.com/class-diagram#grouping-inheritance-arrow-heads */
export class TextInheritanceGrouping {
  private readonly settings: Setting[] = [];

  add(value: string, at: SourceLocation): void {
    this.settings.push({ value, at });
  }

  finish(active: boolean, lines: readonly string[], map: SourceMap, diagnostics: Diagnostic[]):
    { threshold?: number; error?: Diagnostic } {
    if (!active) {
      for (const { at } of this.settings) diagnostics.push(withSourceContext({
        severity: 'warning', code: 'text-style-noop', path: '$', location: at,
        message: 'groupInheritance has no native effect in this diagram family.',
        hint: 'Use Class or Object source, or add groupInheritance to canonical graph layoutOptions.',
      }, lines));
      return {};
    }
    const setting = this.settings.at(-1);
    if (!setting) return {};
    const { at, value } = setting;
    const path = 'layoutOptions.groupInheritance';
    const integer = /^\d+$/.test(value) ? Number(value) : 0;
    if (integer > 2147483647) return {
      error: withSourceContext({
        severity: 'error', code: 'text-unsupported', path: '$', location: at,
        endLocation: { ...at, column: at.column + value.length },
        message: 'groupInheritance overflows the native integer range.',
        hint: 'Use a whole number from 1 through 2147483647. A value of 1 disables grouping.',
      }, lines),
    };
    map[path] = at;
    if (!integer) diagnostics.push(withSourceContext({
      severity: 'warning', code: 'text-style-noop', path, location: at,
      message: `groupInheritance ${value.slice(0, 80)} disables native head grouping.`,
      hint: 'Use 1 to disable grouping or a whole number of at least 2 to group inheritance heads.',
    }, lines));
    return { threshold: Math.max(1, integer) };
  }
}

/** Native source reads a triangle from the drawn parent side, with
 * explicit up and left shafts reversing that preference. Canonical
 * graph relationships keep their semantic direction in every case.
 * PlantUML Class, “Grouping inheritance arrow heads” and “Changing
 * arrows orientation”. https://plantuml.com/class-diagram */
export function separateWrittenInheritance(arrow: string, direction: Direction | undefined,
  leftOwner: DiagramNode | undefined, rightOwner: DiagramNode | undefined): boolean {
  const triangleAtLeft = arrow.startsWith('<|');
  const triangleAtRight = arrow.endsWith('|>');
  if (!triangleAtLeft && !triangleAtRight) return false;
  const turn = direction === 'up' || direction === 'left';
  const parent = turn ? rightOwner : leftOwner;
  const writtenParentFirst = turn ? triangleAtRight : triangleAtLeft;
  return !writtenParentFirst || !parent || !classifierParents.has(parent.kind);
}
