import type { ElkNode } from 'elkjs/lib/elk-api.js';
import type { PlacedNode } from './graph.js';

type DescriptionMetrics = Pick<PlacedNode, 'width' | 'height' | 'headerHeight' | 'descriptionTop' | 'descriptionInset'>;

export function ovalPadding(width: number, height: number) {
  const margin = (Math.SQRT2 - 1) / 2;
  return { x: width * margin, y: height * margin };
}

export function moveOvalText(metrics: DescriptionMetrics, padding: { x: number; y: number }): void {
  metrics.descriptionTop = (metrics.descriptionTop ?? 20) + padding.y;
  metrics.headerHeight += padding.y;
  metrics.descriptionInset = (metrics.descriptionInset ?? 36) + padding.x;
}

export interface OvalScope {
  node: ElkNode;
  metrics: DescriptionMetrics;
  contentTop: number;
}

/** PlantUML Deployment “Nestable elements” includes Storage. Inscribe
 * the complete rectangular content area in the oval, including padding.
 * Size the deepest oval scopes first so an outer scope includes their
 * finished bounds. The last ELK pass routes against the expanded boxes.
 * https://plantuml.com/deployment-diagram */
export async function layoutOvalScopes(root: ElkNode, scopes: readonly OvalScope[], layout: (node: ElkNode) => Promise<ElkNode>) {
  let result = await layout(root);
  if (!scopes.length) return result;
  const scopeById = new Map(scopes.map(scope => [scope.node.id, scope]));
  const levels: OvalScope[][] = [];
  const pending = [{ node: root, depth: 0 }];
  for (let index = 0; index < pending.length; index++) {
    const { node, depth } = pending[index]!;
    const scope = scopeById.get(node.id);
    if (scope) (levels[depth] ??= []).push(scope);
    for (const child of node.children ?? []) pending.push({ node: child, depth: depth + 1 });
  }
  for (const level of levels.reverse()) {
    if (!level) continue;
    const positions = new Map<string, ElkNode>();
    const boxes = [result];
    for (let index = 0; index < boxes.length; index++) {
      const box = boxes[index]!;
      positions.set(box.id, box);
      for (const child of box.children ?? []) boxes.push(child);
    }
    for (const { node, metrics, contentTop } of level) {
      const box = positions.get(node.id)!;
      const laidWidth = box.width ?? 0, laidHeight = box.height ?? 0;
      const width = Math.max(laidWidth, metrics.width), height = Math.max(laidHeight, metrics.height);
      const padding = ovalPadding(width, height);
      moveOvalText(metrics, padding);
      node.layoutOptions = {
        ...node.layoutOptions,
        'elk.padding': `[top=${contentTop + padding.y},left=${30 + padding.x},` +
          `bottom=${30 + height - laidHeight + padding.y},right=${30 + width - laidWidth + padding.x}]`,
      };
    }
    result = await layout(root);
  }
  return result;
}
