import type { StyleRule, StyleSelector } from './model.js';
import { boxedClassifierKinds } from './registry.js';

const classKinds = boxedClassifierKinds.filter(kind => kind !== 'object');
const classFontTargets = new Map<string, readonly GraphTextTarget[]>([
  ['classfontname', ['node-header']],
  ['classattributefontname', ['node-header', 'node-member', 'qualifier']],
  ['classstereotypefontname', ['node-stereotype']],
]);
type GraphTextTarget = Extract<StyleSelector['target'], 'node-header' | 'node-member' | 'node-stereotype' | 'qualifier'>;
const defaultTargets: readonly GraphTextTarget[] = ['node-header', 'node-member', 'node-stereotype', 'qualifier'];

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
  const rules: StyleRule[] = [];
  for (const target of key === 'defaultfontname' ? defaultTargets : classFontTargets.get(key) ?? []) {
    const qualifiers = stereotype === undefined ? {} : { stereotype, stereotypeCase: 'insensitive' as const };
    const selector = { target, cascade: 'source-order' as const, ...qualifiers };
    if (key === 'defaultfontname' || target === 'qualifier') {
      rules.push({ selector, style: { text: { font } } });
    } else {
      for (const kind of classKinds) rules.push({ selector: { ...selector, kind, notation: 'classifier-box' }, style: { text: { font } } });
    }
  }
  return rules;
}
