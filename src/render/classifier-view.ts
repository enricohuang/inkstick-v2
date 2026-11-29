import { classifierSpot, classifierViewNotation } from '../classifier-notations.js';
import { visibilitySymbols } from '../members.js';
import type { DiagramNode, Member, NodeKind, Spot, ViewRule, ViewSelector, Visibility } from '../model.js';

interface CompartmentView {
  visible: boolean;
  omitEmpty: boolean;
  hiddenVisibilities: Set<Visibility>;
}

export interface ClassifierView {
  stereotype: boolean;
  spot?: boolean;
  attributes: CompartmentView;
  operations: CompartmentView;
}

export function matchesViewSelector(node: DiagramNode, selector: ViewSelector): boolean {
  switch (selector.kind) {
    case 'all': return true;
    case 'id': return node.id === selector.value;
    case 'node-kind': return node.kind === selector.value;
    case 'classifier-notation': return classifierViewNotation(node) === selector.value;
    case 'stereotype': {
      const names = node.stereotypes?.map(value => typeof value === 'string' ? value : value.name) ?? [node.stereotype];
      return names.includes(selector.value);
    }
  }
}

const compartment = (): CompartmentView => ({ visible: true, omitEmpty: false, hiddenVisibilities: new Set() });

/** PlantUML Class “Hide attributes, methods...” applies ordered presentation
 * controls. Keep canonical Features and Stereotype applications intact for
 * interchange. See UML 2.5.1 §§9.2.4.1 and 12.3.4.
 * https://plantuml.com/class-diagram
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function classifierView(node: DiagramNode, rules: readonly ViewRule[]): ClassifierView | undefined {
  const matching = rules.filter(rule => matchesViewSelector(node, rule.selector));
  if (!matching.length) return;
  const view: ClassifierView = { stereotype: true, attributes: compartment(), operations: compartment() };
  for (const rule of matching) {
    const visible = rule.action === 'show';
    if (rule.area === 'stereotype' || rule.area === 'spot') {
      view[rule.area] = visible;
      continue;
    }
    const panes = rule.area === 'members' ? [view.attributes, view.operations] : [view[rule.area]];
    for (const pane of panes) {
      if (rule.visibility) {
        if (visible) pane.hiddenVisibilities.delete(rule.visibility);
        else pane.hiddenVisibilities.add(rule.visibility);
      } else if (rule.empty) pane.omitEmpty = !visible;
      else pane.visible = visible;
    }
  }
  return view;
}

const defaultSpotLetters: Partial<Record<NodeKind, string>> = {
  'association-class': 'C', interface: 'I', enumeration: 'E', datatype: 'D', stereotype: 'S', metaclass: 'M',
};

export function visibleClassifierSpot(node: DiagramNode, view?: ClassifierView): Spot | undefined {
  if (view?.spot === false || node.interfaceNotation === 'circle') return;
  const authored = classifierSpot(node);
  if (authored || !view?.spot) return authored;
  const label = node.kind === 'class' ? (node.abstract ? 'A' : 'C') : defaultSpotLetters[node.kind];
  if (label) return { label, color: '#ADD1B2' };
}

const visibilityPrefixes = new Map(Object.entries(visibilitySymbols).map(([name, prefix]) => [prefix, name as Visibility]));

export function visibleMember(member: Member, operation: boolean, node: DiagramNode, view?: ClassifierView): boolean {
  if (!view) return true;
  // A structured row may intentionally render an escaped prefix as literal
  // text. Its visibility comes from the field, not the displayed character.
  const visibility = typeof member === 'string' ? visibilityPrefixes.get(member[0] ?? '') : member.visibility;
  if (!visibility) return true;
  const method = typeof member === 'object' && member.displayKind
    ? member.displayKind === 'method'
    : operation || node.kind === 'object' && (typeof member === 'string' ? member : member.display ?? member.name).includes('(');
  return !(method ? view.operations : view.attributes).hiddenVisibilities.has(visibility);
}
