import type { StyleRule, StyleSelector } from '../model.js';
import { styleSpecificity } from './page-style.js';

interface StyleSubject {
  id?: string;
  kind?: string;
  notation?: StyleSelector['notation'];
  stereotypes?: readonly (string | undefined)[];
}

export function matchingStyleRules(rules: readonly StyleRule[], subject: StyleSubject): StyleRule[] {
  const { id, kind, notation, stereotypes = [] } = subject;
  const ranks = new Map<StyleRule, number>();
  const matching = rules.filter(rule => {
    const selector: StyleSelector = rule.selector;
    if (selector.id !== undefined && selector.id !== id
      || selector.kind !== undefined && selector.kind !== kind
      || kind !== undefined && selector.excludeKinds?.includes(kind)
      || selector.notation !== undefined && selector.notation !== notation) return false;
    const stereotype = selector.stereotype;
    if (stereotype === undefined) return true;
    const position = stereotypes.findIndex(name => selector.stereotypeCase === 'insensitive'
      ? name?.toLowerCase() === stereotype.toLowerCase() : name === stereotype);
    if (position < 0) return false;
    if (selector.stereotypePriority === 'first') ranks.set(rule, position);
    return true;
  });
  // PlantUML Style, “Adding user defined style targets (stereotype)”.
  // At equal specificity the first displayed label wins the property
  // tie. Apply later labels first so their other properties survive.
  // https://plantuml.com/style-evolution
  return ranks.size ? matching.sort((a, b) => styleSpecificity(a.selector) - styleSpecificity(b.selector)
    || (ranks.get(b) ?? 0) - (ranks.get(a) ?? 0)) : matching;
}
