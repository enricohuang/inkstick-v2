import type { DiagramNode } from '../model.js';
import type { DrawingSurface } from './canvas.js';
import type { PlacedNode } from './graph.js';

export const deploymentBevel = 10;

export function isDeploymentNode(node: DiagramNode): boolean {
  return node.kind === 'device' || node.kind === 'execution-environment';
}

export function drawDeploymentNode(canvas: DrawingSurface, { node, x, y, width, height }: PlacedNode): void {
  const depth = deploymentBevel;
  const faceRight = x + width - depth;
  const top = y + depth;
  const right = x + width;
  const bottom = y + height;
  // OMG UML 2.5.1 §§19.2.4 and 19.4.4 use the same three-faced Node
  // silhouette for Device and ExecutionEnvironment. The header distinguishes them.
  canvas.group('data-deployment-node="true"', () => {
    canvas.rectangle(x, top, width - depth, height - depth, `${node.id}:front`);
    canvas.outline([
      { x, y: top }, { x: x + depth, y }, { x: right, y }, { x: faceRight, y: top },
    ], `${node.id}:top`);
    canvas.outline([
      { x: faceRight, y: top }, { x: right, y }, { x: right, y: bottom - depth }, { x: faceRight, y: bottom },
    ], `${node.id}:side`);
  });
}
