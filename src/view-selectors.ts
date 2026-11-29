import { classifierViewNotation } from './classifier-notations.js';
import type { DiagramNode, ViewSelector } from './model.js';

/** Classifier notation and stereotype names remain available to all
 * selectors after their corresponding captions are hidden. UML 2.5.1
 * §§9.2 and 12.3.4. https://www.omg.org/spec/UML/2.5.1/PDF */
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
