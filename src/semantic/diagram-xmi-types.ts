import type { UmlDiagramAtom } from './diagram-resources.js';
import type { UmlModelIdentity } from './ownership.js';
import type { MetamodelSourceIdentity } from './metamodel-source-graph.js';

export interface DiagramXmiTrail {
  readonly field: string;
  readonly index: number;
}
export interface DiagramXmiAddress {
  readonly owner: UmlModelIdentity;
  readonly trail: readonly DiagramXmiTrail[];
}

export interface DiagramXmiPropertyPreservation extends DiagramXmiAddress {
  readonly property: MetamodelSourceIdentity;
  readonly values: readonly UmlDiagramAtom[];
  readonly reason: 'empty' | 'default' | 'derived' | 'opposite' | 'real-approximation' | 'association-end';
}

export interface DiagramXmiFieldSpellings extends DiagramXmiAddress {
  readonly fields: readonly { readonly property: MetamodelSourceIdentity; readonly name: string }[];
}
