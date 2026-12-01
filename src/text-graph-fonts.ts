import type { DiagramType, NodeKind, StyleRule, StyleSelector, TextStyle } from './model.js';
import { boxedClassifierKinds } from './registry.js';

const classKinds = boxedClassifierKinds.filter(kind => kind !== 'object');
const classFontTargets = new Map<string, readonly GraphTextTarget[]>([
  ['classfontname', ['node-header']],
  ['classattributefontname', ['node-header', 'node-member', 'qualifier']],
  ['classstereotypefontname', ['node-stereotype']],
]);
type GraphTextTarget = Extract<StyleSelector['target'], 'node-header' | 'node-member' | 'node-stereotype' | 'qualifier' | 'edge'>;
const defaultTargets: readonly GraphTextTarget[] = ['node-header', 'node-member', 'node-stereotype', 'qualifier', 'edge'];
const ignoredArrowNames = new Set(['classarrowfontname', 'componentarrowfontname', 'usecasearrowfontname', 'actorarrowfontname']);
export const legacyGraphFontKey = '(?:class(?:attribute|stereotype)?|(?:class|state|component|usecase|actor)?arrow)fontname';
type TextScope = Pick<StyleSelector, 'diagram' | 'stereotype' | 'stereotypeCase' | 'stereotypePriority'>;

function textRules(text: TextStyle, targets: readonly GraphTextTarget[], scope: TextScope, kinds?: readonly NodeKind[]): StyleRule[] {
  return targets.flatMap<StyleRule>(target => {
    const common = { cascade: 'source-order' as const, ...scope };
    const style = { text };
    if (target === 'edge') return [{ selector: { target, ...common }, style }];
    const selector = { target, ...common };
    return kinds && target !== 'qualifier'
      ? kinds.map(kind => ({ selector: { ...selector, kind, notation: 'classifier-box' }, style }))
      : [{ selector, style }];
  });
}

export function isGraphFontProperty(key: string): boolean {
  return classFontTargets.has(key) || key === 'arrowfontname' || key === 'statearrowfontname' || ignoredArrowNames.has(key);
}

export const isIgnoredArrowFont = (key: string): boolean => ignoredArrowNames.has(key);

export function graphDefaultTextRules(text: TextStyle): StyleRule[] {
  return textRules(text, defaultTargets, {});
}

/** PlantUML Skinparam “Nested” and “Font color, name and size”. The
 * legacy ClassAttribute face also supplies the name line and qualifiers.
 * Qualifiers resolve by owning element, including for Object views.
 * Native 1.2026.8 exercises both effects. Keep declaration order for
 * ordinary rules and compare legacy stereotype qualifiers case-insensitively.
 * https://plantuml.com/skinparam */
export function graphSkinFontRules(key: string, font: string, stereotype?: string, arrowFamilies?: readonly DiagramType[]): StyleRule[] {
  const scope = stereotype === undefined ? {} : { stereotype, stereotypeCase: 'insensitive' as const };
  if (key === 'arrowfontname' || key === 'statearrowfontname') {
    const families = arrowFamilies ?? (key === 'statearrowfontname' ? ['state'] as const : [undefined]);
    return families.flatMap(diagram => textRules({ font }, ['edge'], { ...scope, ...(diagram && { diagram }) }));
  }
  return textRules({ font }, classFontTargets.get(key) ?? [], scope, classKinds);
}

/** PlantUML Class “Skinned Stereotypes” and Skinparam, “Font color,
 * name and size”. In 1.2026.8 an explicit ClassStereotype size keeps
 * priority over the raw DefaultFontSize fallback in either order.
 * Ordinary name and member sizes follow the usual declaration order.
 * https://plantuml.com/class-diagram
 * https://plantuml.com/skinparam */
export function graphClassSizeRules(key: string, text: TextStyle, stereotype?: string): StyleRule[] {
  const scope = { diagram: 'class' as const,
    ...(stereotype !== undefined && { stereotype: stereotype.trim() || stereotype, stereotypeCase: 'insensitive' as const }) };
  const targets = classFontTargets.get(key.replace(/size$/, 'name')) ?? [];
  const rules = textRules(text, targets, scope, classKinds);
  if (key === 'classstereotypefontsize') {
    for (const { selector } of rules) selector.cascade = 'specificity';
  }
  return rules;
}

interface CssFontScope {
  role?: 'class' | 'object' | 'arrow';
  stereotype?: string;
  family?: readonly DiagramType[];
  metadataDefaults: boolean;
}

/** PlantUML Style “Current Working Model” nests family and stereotype
 * selectors. Keep the document defaults separate from body selectors
 * because the two consumers inherit different scopes.
 * https://plantuml.com/style-evolution */
export function graphCssFontScope(scopes: readonly string[], families: Record<string, readonly DiagramType[]>): CssFontScope | undefined {
  let role: CssFontScope['role'];
  let stereotype: string | undefined;
  let family: CssFontScope['family'];
  let element = false;
  for (const token of scopes) {
    const name = token.toLowerCase();
    if (Object.hasOwn(families, name) && !family) family = families[name];
    else if ((name === 'class' || name === 'object' || name === 'arrow') && !role) role = name;
    else if (/^\.[\w-]+$/.test(token) && stereotype === undefined) stereotype = token.slice(1);
    else if (name === 'element') element = true;
    else if (name !== 'root') return;
  }
  return { role, stereotype, family, metadataDefaults: !element && role === undefined && stereotype === undefined };
}

/** Class CSS fonts include compartment and qualifier text. Object CSS
 * selects the instance name and slots. Both retain ordinary stereotype
 * captions on their own font role. Verified with PlantUML 1.2026.8. */
export function graphCssTextRules(text: TextStyle, { role, stereotype, family }: CssFontScope): StyleRule[] {
  const targets: GraphTextTarget[] = role === 'arrow' ? ['edge'] : ['node-header', 'node-member'];
  if (role !== 'arrow' && role !== 'object') targets.push('qualifier');
  if (!role) targets.push('edge');
  const kinds = role === 'class' ? classKinds : role === 'object' ? ['object' as const] : undefined;
  return (family ?? [undefined]).flatMap(diagram => textRules(text, targets, {
    ...(diagram && { diagram }), ...(stereotype !== undefined && { stereotype, stereotypePriority: 'first', stereotypeCase: 'insensitive' }),
  }, kinds));
}
