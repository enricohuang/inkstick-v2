import type { NodeKind } from './model.js';

export const descriptionShapes = ['agent', 'artifact', 'card', 'component', 'frame', 'label', 'rectangle'] as const;
export type DescriptionShape = typeof descriptionShapes[number];

export interface DescriptionShapeDefinition {
  keyword: string;
  kind: NodeKind;
  nestable: boolean;
}

/** PlantUML Deployment, “Declaring element” and “Nestable elements”.
 * Several stencils share a visual group role. The declared node kind
 * supplies any UML identity regardless of its silhouette.
 * https://plantuml.com/deployment-diagram */
export const descriptionShapeDefinitions: Record<DescriptionShape, DescriptionShapeDefinition> = {
  agent: { keyword: 'agent', kind: 'group', nestable: false },
  artifact: { keyword: 'artifact', kind: 'artifact', nestable: true },
  card: { keyword: 'card', kind: 'group', nestable: true },
  component: { keyword: 'component', kind: 'component', nestable: true },
  frame: { keyword: 'frame', kind: 'group', nestable: true },
  label: { keyword: 'label', kind: 'group', nestable: false },
  rectangle: { keyword: 'rectangle', kind: 'group', nestable: true },
};
