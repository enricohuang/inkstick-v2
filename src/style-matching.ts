import type { StyleRule, StyleSelector } from './model.js';

export const styleSpecificity = (selector: StyleSelector): number =>
  (selector.id === undefined ? 0 : 1_000) + (selector.stereotype === undefined && selector.styleClass === undefined ? 0 : 100)
  + (selector.cascade === 'source-order' ? 0 : (selector.kind === undefined ? 0 : 10)
    + (selector.notation === undefined ? 0 : 10) + (selector.descriptionShape === undefined ? 0 : 10)
    + (selector.noteShape === undefined ? 0 : 10)
    + (selector.spotLabel === undefined ? 0 : 10)
    + (selector.visibility === undefined ? 0 : 10)
    + (selector.workflowScope === undefined ? 0 : 10)
    + ('labelPlacement' in selector && selector.labelPlacement !== undefined ? 10 : 0)
    + (selector.target === 'element' ? 0 : 1));

interface StyleSubject {
  id?: string;
  kind?: string;
  notation?: StyleSelector['notation'];
  descriptionShape?: StyleSelector['descriptionShape'];
  noteShape?: StyleSelector['noteShape'];
  spotLabel?: StyleSelector['spotLabel'];
  visibility?: StyleSelector['visibility'];
  stereotypes?: readonly (string | undefined)[];
  styleClasses?: readonly string[];
  labelPlacement?: 'adjacent' | 'node';
  workflowScope?: StyleSelector['workflowScope'];
  stereotypeOrder?: readonly string[];
  stereotypeLabels?: readonly string[];
}

export function matchingStyleRules(rules: readonly StyleRule[], subject: StyleSubject): StyleRule[] {
  const { id, kind, notation, descriptionShape, stereotypes = [], styleClasses = [], labelPlacement = 'adjacent' } = subject;
  const ranks = new Map<StyleRule, number>();
  const matching = rules.filter(rule => {
    const selector: StyleSelector = rule.selector;
    // Omitted placement selects the ordinary adjacent caption. Its
    // presentation selector never changes the relationship's semantics.
    const placement = 'labelPlacement' in rule.selector ? rule.selector.labelPlacement : undefined;
    if (placement !== undefined && placement !== labelPlacement) return false;
    if (selector.id !== undefined && selector.id !== id
      || id !== undefined && selector.excludeIds?.includes(id)
      || selector.kind !== undefined && selector.kind !== kind
      || kind !== undefined && selector.excludeKinds?.includes(kind)
      || selector.descriptionShape !== undefined && selector.descriptionShape !== descriptionShape
      || selector.noteShape !== undefined && selector.noteShape !== subject.noteShape
      || selector.spotLabel !== undefined && selector.spotLabel !== subject.spotLabel
      || selector.visibility !== undefined && selector.visibility !== subject.visibility
      || selector.workflowScope !== undefined && selector.workflowScope !== subject.workflowScope
      || selector.notation !== undefined && selector.notation !== notation) return false;
    const { stereotype, styleClass } = selector;
    if (stereotype === undefined && styleClass === undefined) return true;
    const names = (selector.styleClass !== undefined ? subject.stereotypeLabels : undefined)
      ?? (selector.stereotypePriority ? subject.stereotypeOrder : undefined) ?? stereotypes;
    const position = stereotype === undefined ? -1 : names.findIndex(name => selector.stereotypeCase === 'insensitive'
      ? name?.toLowerCase() === stereotype.toLowerCase() : name === stereotype);
    const matchesClass = styleClass !== undefined && styleClasses.includes(styleClass);
    if (position < 0 && !matchesClass) return false;
    if (selector.stereotypePriority === 'first') ranks.set(rule, position >= 0 ? position : stereotypes.length);
    return true;
  });
  // PlantUML Style, “Adding user defined style targets (stereotype)”.
  // Apply later displayed labels first so their other properties survive.
  // Exact classes are a set. Source order breaks ties between class rules.
  // https://plantuml.com/style-evolution
  return ranks.size ? matching.sort((a, b) => styleSpecificity(a.selector) - styleSpecificity(b.selector)
    || (ranks.get(b) ?? 0) - (ranks.get(a) ?? 0)) : matching;
}
