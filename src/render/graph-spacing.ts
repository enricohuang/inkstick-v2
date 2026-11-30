import type { GraphDiagram } from '../model.js';

/** ELK CoreOptions spacing.nodeNode and ELK Layered
 * nodeNodeBetweenLayers use separate logical distances. Keep an
 * explicit zero and leave each existing scope's default intact.
 * https://eclipse.dev/elk/reference/options/org-eclipse-elk-spacing-nodeNode.html
 * https://eclipse.dev/elk/reference/options/org-eclipse-elk-layered-spacing-nodeNodeBetweenLayers.html */
export function graphMinimumSpacing(diagram: Pick<GraphDiagram, 'spacing' | 'layoutOptions'>, defaultRank: number) {
  return {
    nodes: diagram.layoutOptions?.nodeSpacing ?? diagram.spacing,
    ranks: diagram.layoutOptions?.rankSpacing ?? defaultRank,
  };
}
