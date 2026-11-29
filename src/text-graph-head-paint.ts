import { colorHex } from './colors.js';
import type { SourceLocation } from './diagnostics.js';
import type { DiagramEdge, DiagramType } from './model.js';
import { PaintError, parseBackgroundPaint } from './paint.js';
import type { SourceMap } from './text-source.js';

type HeadStyle = Pick<NonNullable<DiagramEdge['style']>, 'headColor' | 'headGradient'>;
type Scope = { families?: readonly DiagramType[]; stereotypes?: readonly string[] };
type Declaration = Scope & { style: HeadStyle; origin: SourceLocation };
type Warn = (message: string, origin: SourceLocation, hint?: string) => void;

/** PlantUML “Use styles with CSS” provides diagram and stereotype scopes.
 * “Choosing colors” defines the literal colors and the two-stop syntax.
 * Head paint captures the preceding declarations at each relationship.
 * https://plantuml.com/style-evolution
 * https://plantuml.com/color */
export class TextGraphHeadPaint {
  private readonly declarations: Declaration[] = [];

  constructor(private readonly warn: Warn) {}

  record(value: string, origin: SourceLocation, scope: Scope): void {
    const token = value.replace(/^"(.*)"$/, '$1');
    let style: HeadStyle | undefined;
    if (/^none$/i.test(token)) style = { headColor: 'none' };
    else {
      try {
        const paint = parseBackgroundPaint(token, true, { allowStopHash: true });
        if (typeof paint === 'string') style = { headColor: paint };
        else if (paint) style = { headColor: colorHex(paint.from)!, headGradient: paint };
      } catch (error) {
        if (!(error instanceof PaintError)) throw error;
      }
    }
    if (!style) {
      this.warn(`Arrow head color ${value} uses the native white fallback. Use a CSS color, hexadecimal literal, two-stop gradient or none.`,
        origin, 'Use a CSS color, hexadecimal literal, two valid gradient stops, or none.');
      style = { headColor: '#ffffff' };
    }
    this.declarations.push({ ...scope, style, origin });
  }

  apply(type: DiagramType, edges: readonly DiagramEdge[], map: SourceMap): void {
    // Compact object links use the Class arrow role. Within each scope
    // the latest eligible declaration wins. The first matching member
    // of an ordered class list has priority over all later classes.
    const family = type === 'object' ? 'class' : type;
    const applicable = this.declarations.filter(rule => !rule.families || rule.families.includes(family));
    if (!applicable.length) return;
    const matched = new Set<Declaration>();
    for (const [index, edge] of edges.entries()) {
      const path = `edges.${index}`;
      const at = map[path];
      if (!at) continue;
      const names = edge.styleClasses?.map(name => name.toLowerCase()) ?? [];
      let rank = Number.POSITIVE_INFINITY;
      let selected: Declaration | undefined;
      for (const rule of applicable) {
        const order = rule.stereotypes
          ? names.findIndex(name => rule.stereotypes!.some(selector => selector.toLowerCase() === name))
          : Number.POSITIVE_INFINITY;
        if (order < 0) continue;
        if (rule.stereotypes) matched.add(rule);
        if (rule.origin.line > at.line || order > rank) continue;
        rank = order;
        selected = rule;
      }
      // A direct source color or parallel annotation owns the connector's ink.
      if (!selected || edge.style?.color !== undefined || edge.style?.parallel) continue;
      edge.style = { ...edge.style, ...selected.style };
      map[path + '.style.headColor'] = selected.origin;
      if (selected.style.headGradient) map[path + '.style.headGradient'] = selected.origin;
    }
    for (const rule of applicable) {
      if (rule.stereotypes && !matched.has(rule)) this.warn('Qualified arrow HeadColor matches no relationship style class.',
        rule.origin, 'Add a trailing <<style>> group to a structural link, or use an unqualified arrow selector.');
    }
  }
}
