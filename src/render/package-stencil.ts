import type { DiagramNode } from '../model.js';
import type { Rectangle } from './orthogonal-routing.js';

export const packageTabHeight = 18;
export const packageTabBevel = 10;
export const packageTabWidth = (width: number): number => Math.min(width - packageTabBevel, 80);

export function packageFrameOutline({ x, y, width, height }: Rectangle, tab = packageTabWidth(width)) {
  return [
    { x, y }, { x: x + tab, y }, { x: x + tab + packageTabBevel, y: y + packageTabHeight },
    { x: x + width, y: y + packageTabHeight }, { x: x + width, y: y + height }, { x, y: y + height },
  ];
}

/** The owner remains in the layout and can receive relationships.
 * Suppress only the Package frame and its own caption and contents. */
export function packageFrameHidden(node: DiagramNode): boolean {
  return node.kind === 'package' && node.style?.packageFrame === false;
}

/** UML 2.5.1 §12.2.4 and Figure 12.5 give Package its tab and
 * membership notation. PlantUML Class, “Packages style”, supplies
 * alternate silhouettes for that same namespace. Project the measured
 * stencil on a render copy so member IDs and relationship ends survive.
 * https://www.omg.org/spec/UML/2.5.1/PDF
 * https://plantuml.com/class-diagram */
export function packageStencil(node: DiagramNode): DiagramNode {
  if (packageFrameHidden(node))
    return { ...node, descriptionShape: undefined, descriptionSections: undefined, containerShape: undefined };
  const presentation = node.style?.packageStyle;
  if (!presentation || presentation === 'package' || node.descriptionShape && node.descriptionShape !== 'package') return node;
  return { ...node, descriptionShape: presentation };
}
