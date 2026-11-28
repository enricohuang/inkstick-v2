import type { DiagramType, NodeKind, StyleRule, StyleSelector } from './model.js';
import { boxedClassifierKinds } from './registry.js';

const classKinds = boxedClassifierKinds.filter(kind => kind !== 'object');
const classFontTargets = new Map<string, readonly GraphTextTarget[]>([
  ['classfontname', ['node-header']],
  ['classattributefontname', ['node-header', 'node-member', 'qualifier']],
  ['classstereotypefontname', ['node-stereotype']],
]);
type GraphTextTarget = Extract<StyleSelector['target'], 'node-header' | 'node-member' | 'node-stereotype' | 'qualifier'>;
const defaultTargets: readonly GraphTextTarget[] = ['node-header', 'node-member', 'node-stereotype', 'qualifier'];
type TextScope = Pick<StyleSelector, 'diagram' | 'stereotype' | 'stereotypeCase' | 'stereotypePriority'>;

function fontRules(font: string, targets: readonly GraphTextTarget[], scope: TextScope, kinds?: readonly NodeKind[]): StyleRule[] {
  return targets.flatMap<StyleRule>(target => {
    const selector = { target, cascade: 'source-order' as const, ...scope };
    const style = { text: { font } };
    return kinds && target !== 'qualifier'
      ? kinds.map(kind => ({ selector: { ...selector, kind, notation: 'classifier-box' }, style }))
      : [{ selector, style }];
  });
}

export function isClassifierFontProperty(key: string): boolean {
  return classFontTargets.has(key);
}

/** PlantUML Skinparam “Nested” and “Font color, name and size”. The
 * legacy ClassAttribute face also supplies the name line and qualifiers.
 * Qualifiers resolve by owning element, including for Object views.
 * Native 1.2026.8 exercises both effects. Keep declaration order for
 * ordinary rules and compare legacy stereotype qualifiers case-insensitively.
 * https://plantuml.com/skinparam */
export function classifierSkinFontRules(key: string, font: string, stereotype?: string): StyleRule[] {
  const scope = stereotype === undefined ? {} : { stereotype, stereotypeCase: 'insensitive' as const };
  return key === 'defaultfontname' ? fontRules(font, defaultTargets, scope)
    : fontRules(font, classFontTargets.get(key) ?? [], scope, classKinds);
}

interface CssFontScope {
  role?: 'class' | 'object';
  stereotype?: string;
  family?: readonly DiagramType[];
  metadataDefaults: boolean;
}

/** PlantUML Style “Current Working Model” nests family and stereotype
 * selectors. Keep the document defaults separate from body selectors
 * because the two consumers inherit different scopes.
 * https://plantuml.com/style-evolution */
export function classifierCssFontScope(scopes: readonly string[], families: Record<string, readonly DiagramType[]>): CssFontScope | undefined {
  let role: CssFontScope['role'];
  let stereotype: string | undefined;
  let family: CssFontScope['family'];
  let element = false;
  for (const token of scopes) {
    const name = token.toLowerCase();
    if (Object.hasOwn(families, name) && !family) family = families[name];
    else if ((name === 'class' || name === 'object') && !role) role = name;
    else if (/^\.[\w-]+$/.test(token) && stereotype === undefined) stereotype = token.slice(1);
    else if (name === 'element') element = true;
    else if (name !== 'root') return;
  }
  return { role, stereotype, family, metadataDefaults: !element && role === undefined && stereotype === undefined };
}

/** Class CSS fonts include compartment and qualifier text. Object CSS
 * selects the instance name and slots. Both retain ordinary stereotype
 * captions on their own font role. Verified with PlantUML 1.2026.8. */
export function classifierCssFontRules(font: string, { role, stereotype, family }: CssFontScope): StyleRule[] {
  const targets: GraphTextTarget[] = ['node-header', 'node-member'];
  if (role !== 'object') targets.push('qualifier');
  const kinds = role === 'class' ? classKinds : role === 'object' ? ['object' as const] : undefined;
  return (family ?? [undefined]).flatMap(diagram => fontRules(font, targets, {
    ...(diagram && { diagram }), ...(stereotype !== undefined && { stereotype, stereotypePriority: 'first', stereotypeCase: 'insensitive' }),
  }, kinds));
}
