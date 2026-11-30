import { withSourceContext, type Diagnostic } from './diagnostics.js';
import type { DiagramEdge, DiagramType, StyleRule, StyleSelector } from './model.js';
import { matchingStyleRules, styleSpecificity } from './style-matching.js';
import { mergeStyles } from './style-merge.js';
import type { SourceMap } from './text-source.js';

type LinkRow = { link: { id?: string; kind?: string; styleClasses?: readonly string[]; labelPlacement?: DiagramEdge['labelPlacement'] }; path: string };
type LinkScope = { diagram: DiagramType; target: 'edge' | 'message'; ownerIds: readonly string[] };

type LinkSelector = Extract<StyleRule['selector'], { target: 'edge' | 'message' | 'element' }>;

const isLinkSelector = (selector: StyleRule['selector']): selector is LinkSelector =>
  selector.target === 'edge' || selector.target === 'message' || selector.target === 'element';

const isQualified = (selector: StyleSelector): boolean => selector.stereotype !== undefined || selector.styleClass !== undefined;

export function hasQualifiedLinkRules(rules: readonly StyleRule[]): boolean {
  return rules.some(({ selector }) => isLinkSelector(selector) && isQualified(selector));
}

/** PlantUML “Style (or CSS like style)”, “Adding user defined style
 * targets (stereotype)”. A qualified declaration only sees links
 * written after it. Capture those styles as ordinary ID rules. Keep
 * unqualified defaults reusable and leave authored JSON rules dynamic.
 * https://plantuml.com/style-evolution */
export function lowerLinkStyleSnapshots(
  rules: StyleRule[], rows: readonly LinkRow[], scope: LinkScope, map: SourceMap, lines: readonly string[],
): Diagnostic | undefined {
  const tagged = rows.filter(({ link }) => link.styleClasses?.length);
  if (!tagged.length) return;

  const selectors = rules.map(rule => rule.selector).filter(isLinkSelector).filter(isQualified);
  if (!selectors.length) return;
  for (const selector of selectors) {
    if (scope.diagram === 'object' && selector.target !== 'element' && selector.diagram === 'class' && selector.kind === undefined)
      selector.diagram = 'object'; // Object links consume the compact Class arrow scope.
    if (selector.stereotype === undefined) continue;
    selector.stereotypeCase = 'insensitive';
    selector.styleClass = selector.stereotype.toLowerCase();
  }
  const qualified = rules.flatMap((rule, index) =>
    (rule.selector.target === scope.target || rule.selector.target === 'element') && isQualified(rule.selector)
      ? [{ rule, location: map['styleRules.' + index] }] : []);
  if (!qualified.length) return;

  const occupied = new Set([
    ...scope.ownerIds, ...rows.map(({ link }) => link.id), ...rules.map(({ selector }) => 'id' in selector ? selector.id : undefined),
  ]);
  let ordinal = 0;
  const assignId = () => {
    let id: string;
    do id = '_link_style_' + ++ordinal;
    while (occupied.has(id));
    occupied.add(id);
    return id;
  };
  const captured: StyleRule[] = [];
  const chosen: string[] = [];
  const eligible = qualified.filter(({ rule }) => !rule.selector.diagram || rule.selector.diagram === scope.diagram)
    .sort((a, b) => styleSpecificity(a.rule.selector) - styleSpecificity(b.rule.selector));

  for (const { link, path } of tagged) {
    const origin = map[path] ?? { line: 1, column: 1 };
    link.id ??= assignId();
    map[path + '.id'] ??= origin;
    chosen.push(link.id);
    const available = eligible.filter(entry => (entry.location?.line ?? 1) <= origin.line).map(entry => entry.rule);
    const selected = matchingStyleRules(available, {
      id: link.id, kind: link.kind ?? 'sync', labelPlacement: link.labelPlacement,
      stereotypes: link.styleClasses, styleClasses: link.styleClasses,
    });
    const style = mergeStyles(selected.map(rule => rule.style));
    if (style) {
      map['styleRules.' + (rules.length + captured.length)] = origin;
      captured.push(scope.target === 'edge'
        ? { selector: { target: 'edge', id: link.id }, style }
        : { selector: { target: 'message', id: link.id }, style });
    }
  }
  if (rules.length + captured.length > 4000) return withSourceContext({
    severity: 'error', code: 'text-unsupported', path: 'styleRules', location: map[tagged[0]!.path] ?? { line: 1, column: 1 },
    message: 'Captured link styles exceed the 4000-rule limit.',
    hint: 'Reduce link style rules or split the diagram into separate documents.',
  }, lines);
  for (const { rule } of qualified)
    rule.selector.excludeIds = [...new Set([...(rule.selector.excludeIds ?? []), ...chosen])];
  rules.push(...captured);
}
