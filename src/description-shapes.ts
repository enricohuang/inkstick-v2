import type { NodeKind } from './model.js';

export const descriptionShapes = [
  'action', 'actor', 'actor-business', 'agent', 'artifact', 'boundary', 'card', 'circle', 'cloud', 'collections',
  'component', 'control', 'database', 'entity', 'file', 'folder', 'frame', 'hexagon', 'interface', 'label',
  'node', 'package', 'person', 'process', 'queue', 'rectangle', 'stack', 'storage',
  'usecase', 'usecase-business',
] as const;
export type DescriptionShape = typeof descriptionShapes[number];

const implicitShapes = new Map<string, DescriptionShape>([
  ['actor', 'actor'], ['artifact', 'artifact'], ['component', 'component'], ['database', 'database'],
  ['package', 'package'], ['usecase', 'usecase'], ['group', 'rectangle'], ['system', 'rectangle'],
]);

export function descriptionShapeOf(view: { kind: string; descriptionShape?: DescriptionShape }): DescriptionShape | undefined {
  return view.descriptionShape ?? implicitShapes.get(view.kind);
}

export interface DescriptionShapeDefinition {
  keyword: string;
  kind: NodeKind;
  nestable: boolean;
  externalLabel?: boolean;
}

/** PlantUML Deployment, “Declaring element” and “Nestable elements”.
 * Several stencils share a visual group role. The declared node kind
 * supplies any UML identity regardless of its silhouette.
 * https://plantuml.com/deployment-diagram */
export const descriptionShapeDefinitions: Record<DescriptionShape, DescriptionShapeDefinition> = {
  action: { keyword: 'action', kind: 'group', nestable: true },
  actor: { keyword: 'actor', kind: 'actor', nestable: false, externalLabel: true },
  'actor-business': { keyword: 'actor/', kind: 'actor', nestable: false, externalLabel: true },
  agent: { keyword: 'agent', kind: 'group', nestable: false },
  artifact: { keyword: 'artifact', kind: 'artifact', nestable: true },
  boundary: { keyword: 'boundary', kind: 'group', nestable: false, externalLabel: true },
  card: { keyword: 'card', kind: 'group', nestable: true },
  circle: { keyword: 'circle', kind: 'group', nestable: false, externalLabel: true },
  cloud: { keyword: 'cloud', kind: 'group', nestable: true },
  collections: { keyword: 'collections', kind: 'group', nestable: false, externalLabel: true },
  component: { keyword: 'component', kind: 'component', nestable: true },
  control: { keyword: 'control', kind: 'group', nestable: false, externalLabel: true },
  database: { keyword: 'database', kind: 'group', nestable: true },
  entity: { keyword: 'entity', kind: 'group', nestable: false, externalLabel: true },
  file: { keyword: 'file', kind: 'group', nestable: true },
  folder: { keyword: 'folder', kind: 'group', nestable: true },
  frame: { keyword: 'frame', kind: 'group', nestable: true },
  hexagon: { keyword: 'hexagon', kind: 'group', nestable: true },
  interface: { keyword: 'interface', kind: 'provided-interface', nestable: false, externalLabel: true },
  label: { keyword: 'label', kind: 'group', nestable: false },
  node: { keyword: 'node', kind: 'device', nestable: true },
  package: { keyword: 'package', kind: 'package', nestable: true },
  person: { keyword: 'person', kind: 'group', nestable: false, externalLabel: true },
  process: { keyword: 'process', kind: 'group', nestable: true },
  queue: { keyword: 'queue', kind: 'group', nestable: true },
  rectangle: { keyword: 'rectangle', kind: 'group', nestable: true },
  stack: { keyword: 'stack', kind: 'group', nestable: true },
  storage: { keyword: 'storage', kind: 'group', nestable: true },
  usecase: { keyword: 'usecase', kind: 'usecase', nestable: false },
  'usecase-business': { keyword: 'usecase/', kind: 'usecase', nestable: false },
};
