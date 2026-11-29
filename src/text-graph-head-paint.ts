import { colorHex } from './colors.js';
import type { SourceLocation } from './diagnostics.js';
import type { ColorScheme, DiagramEdge, DiagramType } from './model.js';
import { PaintError, parseBackgroundPaint } from './paint.js';
import type { SourceMap } from './text-source.js';

type HeadStyle = Pick<NonNullable<DiagramEdge['style']>, 'headColor' | 'headGradient'>;
export interface GraphHeadPaintScope {
  families?: readonly DiagramType[];
  stereotypes?: readonly string[];
  stylesheet?: number;
  colorScheme?: ColorScheme;
}
type Declaration = GraphHeadPaintScope & { style: HeadStyle; origin: SourceLocation; binding: string };
type Warn = (message: string, origin: SourceLocation, hint?: string) => void;
type CaptureRule = (edge: string, style: HeadStyle, origin: SourceLocation, colorScheme?: ColorScheme) => void;

/** PlantUML “Use styles with CSS” provides diagram and stereotype scopes.
 * “Choosing colors” defines the literal colors and the two-stop syntax.
 * Head paint captures the preceding declarations at each relationship.
 * https://plantuml.com/style-evolution
 * https://plantuml.com/color */
export class TextGraphHeadPaint {
  private readonly declarations: Declaration[] = [];

  constructor(private readonly warn: Warn) {}

  record(value: string, origin: SourceLocation, scope: GraphHeadPaintScope): void {
    const token = value.replace(/^"(.*)"$/, '$1');
    const dark = scope.colorScheme === 'dark';
    let style: HeadStyle | undefined;
    if (/^none$/i.test(token)) {
      if (dark) this.warn('Media HeadColor none selects the native white fallback.', origin);
      style = { headColor: dark ? '#ffffff' : 'none' };
    } else if (/^transparent$/i.test(token)) {
      style = { headColor: dark ? '#00000000' : 'none' };
    } else {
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
    const binding = JSON.stringify([scope.stylesheet, scope.families,
      scope.stereotypes?.map(name => name.toLowerCase())]);
    this.declarations.push({ ...scope, style, origin, binding });
  }

  apply(type: DiagramType, edges: readonly DiagramEdge[], map: SourceMap, availableRules: number,
    captureRule: CaptureRule): SourceLocation | undefined {
    // Compact object links use the Class arrow role. Within each scope
    // the latest eligible declaration wins. The first matching member
    // of an ordered class list has priority over all later classes.
    const family = type === 'object' ? 'class' : type;
    const applicable = this.declarations.filter(rule => !rule.families || rule.families.includes(family));
    if (!applicable.length) return;
    const matched = new Set<Declaration>();
    const suppressed = new Set<Declaration>();
    const usedIds = new Set(edges.flatMap(edge => edge.id === undefined ? [] : [edge.id]));
    let nextId = 1;
    for (const [index, edge] of edges.entries()) {
      const path = `edges.${index}`;
      const at = map[path];
      if (!at) continue;
      const names = edge.styleClasses?.map(name => name.toLowerCase()) ?? [];
      let rank = Number.POSITIVE_INFINITY;
      let selected: Declaration | undefined;
      const ordinaryByBinding = new Map<string, Declaration>();
      for (const rule of applicable) {
        const order = rule.stereotypes
          ? names.findIndex(name => rule.stereotypes!.some(selector => selector.toLowerCase() === name))
          : Number.POSITIVE_INFINITY;
        if (order < 0) continue;
        if (rule.stereotypes) matched.add(rule);
        if (rule.origin.line > at.line) continue;
        if (rule.colorScheme === undefined) ordinaryByBinding.set(rule.binding, rule);
        if (order > rank) continue;
        rank = order;
        selected = rule;
      }
      // A direct source color or parallel annotation owns the connector's ink.
      if (!selected || edge.style?.color !== undefined || edge.style?.parallel) continue;
      const media = selected.colorScheme !== undefined ? selected : undefined;
      const ordinary = media ? ordinaryByBinding.get(media.binding) : selected;
      if (media && ordinary?.style.headColor === 'none') {
        // A captured ordinary suppression removes the glyph itself.
        // A conditional paint can only color a glyph that is present.
        if (!suppressed.has(media)) this.warn(
          'Ordinary HeadColor none/transparent suppresses glyphs in both schemes; this media override cannot restore them.',
          media.origin);
        suppressed.add(media);
      } else if (media) {
        const count = ordinary ? 2 : 1;
        if (availableRules < count) return media.origin;
        availableRules -= count;
        // The source edge owns this snapshot. An ID rule leaves room for
        // both paints and the canonical edge's own explicit override.
        let id = edge.id;
        if (id === undefined) {
          do id = `_head_${nextId++}`;
          while (usedIds.has(id));
          usedIds.add(id);
          edge.id = id;
          map[path + '.id'] = at;
        }
        if (ordinary) captureRule(id, ordinary.style, ordinary.origin);
        const style = ordinary?.style.headGradient && !media.style.headGradient
          ? { ...media.style, headGradient: null } : media.style;
        captureRule(id, style, media.origin, media.colorScheme);
        continue;
      }
      if (ordinary) {
        edge.style = { ...edge.style, ...ordinary.style };
        map[path + '.style.headColor'] = ordinary.origin;
        if (ordinary.style.headGradient) map[path + '.style.headGradient'] = ordinary.origin;
      }
    }
    for (const rule of applicable) {
      if (rule.stereotypes && !matched.has(rule)) this.warn('Qualified arrow HeadColor matches no relationship style class.',
        rule.origin, 'Add a trailing <<style>> group to a structural link, or use an unqualified arrow selector.');
    }
  }
}
