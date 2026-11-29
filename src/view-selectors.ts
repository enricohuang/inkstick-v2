import { classifierViewNotation } from './classifier-notations.js';
import type { DiagramNode, Port, ViewSelector } from './model.js';

/** Classifier notation and stereotype names remain available to all
 * selectors after their corresponding captions are hidden. UML 2.5.1
 * §§9.2 and 12.3.4. https://www.omg.org/spec/UML/2.5.1/PDF */
export function matchesViewSelector(node: DiagramNode, selector: ViewSelector, unlinked = false): boolean {
  switch (selector.kind) {
    case 'all': return true;
    case 'id': return node.id === selector.value;
    case 'port': return false;
    case 'node-kind': return node.kind === selector.value;
    case 'classifier-notation': return classifierViewNotation(node) === selector.value;
    case 'stereotype': return hasStereotype(node, selector.value);
    case 'tag': return node.tags?.includes(selector.value) ?? false;
    case 'unlinked': return unlinked;
  }
}

function hasStereotype(item: Pick<DiagramNode, 'stereotype' | 'stereotypes'>, name: string): boolean {
  return item.stereotypes?.some(value => (typeof value === 'string' ? value : value.name) === name) ?? item.stereotype === name;
}

/** UML 2.5.1 §11.3.4 locates the Port on its owner. Match explicit
 * owner and Port IDs independently of captions and tag spelling.
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function matchesPortViewSelector(owner: string, port: Port, selector: ViewSelector, unlinked = false): boolean {
  switch (selector.kind) {
    case 'all': return true;
    case 'port': return owner === selector.owner && port.id === selector.value;
    case 'stereotype': return hasStereotype(port, selector.value);
    case 'tag': return port.tags?.includes(selector.value) ?? false;
    case 'unlinked': return unlinked;
    default: return false;
  }
}
