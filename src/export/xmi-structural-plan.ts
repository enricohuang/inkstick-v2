import type { DiagramEdge, DiagramNode, GraphDiagram, NodeKind } from '../model.js';
import { interfaceRealizationClient } from '../realizations.js';
import type { XmiContext } from './xmi-context.js';

interface Entity {
  node: DiagramNode;
  index: number;
  kind: string;
  owner?: string;
  role: 'packagedElement' | 'nestedClassifier' | 'nestedNode';
}
export interface StructuralRelationship {
  edge: DiagramEdge;
  index: number;
  kind: string;
  owner?: string;
  role: string;
}
interface Binding {
  edge: DiagramEdge;
  index: number;
  kind: 'deployment' | 'implementation' | 'residence';
}
const kinds: Partial<Record<NodeKind, string>> = {
  package: 'Package', class: 'Class', interface: 'Interface', 'provided-interface': 'Interface',
  'required-interface': 'Interface', enumeration: 'Enumeration', datatype: 'DataType', component: 'Component',
  artifact: 'Artifact', device: 'Device', 'execution-environment': 'ExecutionEnvironment', actor: 'Actor', usecase: 'UseCase',
};
const locations = ['Device', 'ExecutionEnvironment', 'Node'];
const associationKinds = ['association', 'directed-association', 'aggregation', 'composition'];

/** Build the record of resolved identities before choosing wire attributes.
 * UML 1.4/1.5 §§2.5.2.12, 2.5.2.18 and 2.5.2.29 distinguish residence and
 * deployment from namespace ownership. Transparent view groups provide
 * no target identity or semantic Namespace. */
export function planStructuralXmi({ model, dialect, diagnose }: XmiContext<GraphDiagram>) {
  const legacy = dialect === 'argo';
  const nativeLegacy = model.umlVersion === '1.4' || model.umlVersion === '1.5';
  if (nativeLegacy && !legacy && model.nodes.some(node => ['component', 'device'].includes(node.kind)))
    diagnose('xmi-implementation-carrier', 'umlVersion',
      'Native UML 1.x Components and Nodes cannot be silently migrated into this modern structural carrier.',
      'Choose argo for selected legacy identities and bindings; a modern Component is a different language element.', 'error');

  const nodes = new Map(model.nodes.map(node => [node.id, node]));
  const entities: Entity[] = [];
  for (const [index, node] of model.nodes.entries()) {
    const kind = legacy && ['device', 'execution-environment'].includes(node.kind) ? 'Node'
      : nativeLegacy && legacy && node.kind === 'object' ? 'Object' : kinds[node.kind];
    if (kind) entities.push({ node, index, kind, role: 'packagedElement' });
  }
  const byId = new Map(entities.map(entity => [entity.node.id, entity]));
  for (const entity of entities) {
    let parent = entity.node.parent;
    while (parent) {
      const candidate = byId.get(parent);
      if (candidate && !(nativeLegacy && (candidate.kind === 'Node' ||
          (candidate.kind === 'Component' && entity.kind !== 'Component')))) {
        if (candidate.kind === 'Package' || candidate.kind === 'Component') {
          entity.owner = parent;
          break;
        }
        if (entity.kind !== 'Package' && ['Class', 'Interface', ...locations].includes(candidate.kind)) {
          entity.owner = parent;
          entity.role = locations.includes(candidate.kind) && locations.includes(entity.kind) ? 'nestedNode' : 'nestedClassifier';
          break;
        }
        diagnose('xmi-structural-owner', 'nodes.' + entity.index + '.parent',
          'This displayed parent cannot own this element through the selected UML structural role; the carrier uses the next compatible ancestor.',
          'The original parent is annotated. Visual grouping does not imply deployment or use-case subject identities.');
      }
      parent = nodes.get(parent)!.parent;
    }
    if (legacy && !nativeLegacy && locations.includes(entity.kind) && ['device', 'execution-environment'].includes(entity.node.kind))
      diagnose('xmi-structural-legacy-kind', 'nodes.' + entity.index + '.kind',
        'UML 1.4 uses a Node carrier for modern Device/ExecutionEnvironment identities.',
        'Use standard, star or script for the distinct modern kinds; this is not a behavioral migration.');
    if (['provided-interface', 'required-interface'].includes(entity.node.kind))
      diagnose('xmi-structural-interface', 'nodes.' + entity.index + '.kind',
        'This interface symbol retains an Interface identity; the symbol alone does not resolve a providing/requiring contract.',
        'Explicit InterfaceRealization is mapped when its classifier/contract are resolved. Symbols and ports remain annotated.');
    const { attributes, operations, body, constraints, ports, templateParameters } = entity.node;
    if (attributes.length || operations.length || body.length || constraints.length || ports.length || templateParameters?.length)
      diagnose('xmi-structural-features', 'nodes.' + entity.index,
        'Displayed members, ports, templates, constraints and prose remain passive data in this structural export.',
        'Resolved feature types, property ownership, port contracts and extension points need separate canonical identities; no signature is executed or inferred.');
  }
  if (model.nodes.some(node => node.kind !== 'note' && !byId.has(node.id))) diagnose('xmi-structural-view', 'nodes',
    'Visual groups, system boundaries and database stencils remain passive authoring data.',
    'Children attach to their nearest compatible semantic ancestor. No Class, Package, subject or Deployment is invented for a visual boundary.');

  const relationships: StructuralRelationship[] = [];
  const bindings: Binding[] = [];
  for (const [index, edge] of model.edges.entries()) {
    if (edge.kind === 'annotation') continue;
    const path = 'edges.' + index;
    if (edge.associationAttachment) diagnose('xmi-association-attachment', path,
      'The displayed relationship box remains a presentation attachment.',
      'Read the retained model annotations for its node identity.');
    const from = byId.get(edge.from), to = byId.get(edge.to);
    const skip = (message: string) => diagnose('xmi-structural-relation', path, message,
      'The canonical edge stays annotated, including its direction. Resolve the missing identities before requesting typed interchange.');
    if (edge.implementationBinding) {
      if (nativeLegacy !== legacy) diagnose('xmi-implementation-carrier', path + '.implementationBinding',
        'The selected carrier has different implementation-binding semantics from this model.',
        'Use argo for UML 1.x bindings and standard/star/script for UML 2 Deployments and Manifestations. No automatic migration is performed.', 'error');
      if (!from || !to) diagnose('xmi-implementation-endpoint', path,
        'An explicit binding endpoint has no selected structural XMI identity.',
        'Resolve its semantic carrier before export; association junctions/classes and unresolved feature identities are outside this structural subset.', 'error');
      const { kind } = edge.implementationBinding;
      if (legacy) bindings.push({ edge, index, kind });
      else {
        const deploy = kind === 'deployment';
        relationships.push({ edge, index, kind: deploy ? 'Deployment' : 'Manifestation',
          owner: deploy ? edge.to : edge.from, role: deploy ? 'deployment' : 'manifestation' });
      }
      continue;
    }
    if (!from || !to) {
      skip('This relationship endpoint has no exported semantic identity (including unresolved port or visual-boundary endpoints).');
      continue;
    }
    let kind: string, owner: string | undefined, role: string = 'packagedElement';
    if (edge.kind === 'extend') {
      skip('Extend requires resolved extension points owned by the extended UseCase; displayed prose cannot provide those identities.');
      continue;
    }
    if (['connector', 'assembly', 'delegation', 'link'].includes(edge.kind)) {
      skip('This connection lacks resolved connector-end/role ownership or instance-link identities in this carrier.');
      continue;
    }
    if (edge.kind === 'include') {
      if (from.kind !== 'UseCase' || to.kind !== 'UseCase') {
        skip('Include requires two UseCase identities.');
        continue;
      }
      kind = 'Include';
      if (!legacy) { owner = edge.from; role = 'include'; }
    } else if (edge.kind === 'import' || edge.kind === 'merge') {
      if (from.kind !== 'Package' || to.kind !== 'Package') {
        skip('This package relationship requires resolved Package identities.');
        continue;
      }
      if (legacy && edge.kind === 'merge') {
        skip('UML 1.4 has no modern PackageMerge carrier; no merge execution is inferred.');
        continue;
      }
      kind = edge.kind === 'import' ? legacy ? 'Permission' : 'PackageImport' : 'PackageMerge';
      if (!legacy) { owner = edge.from; role = edge.kind === 'import' ? 'packageImport' : 'packageMerge'; }
    } else if (edge.kind === 'generalization') {
      if (from.kind === 'Package' || to.kind === 'Package' || (from.kind !== to.kind &&
          [from.kind, to.kind].some(kind => kind === 'Actor' || kind === 'UseCase'))) {
        skip('This Generalization does not have compatible classifier identities.');
        continue;
      }
      kind = 'Generalization';
      if (!legacy) { owner = edge.from; role = 'generalization'; }
    } else if (edge.kind === 'dependency' || edge.kind === 'realization') {
      kind = edge.kind === 'dependency' ? 'Dependency' : legacy ? 'Abstraction' : 'Realization';
      if (!legacy && edge.kind === 'realization' && edge.realizationType === 'interface') {
        if (!interfaceRealizationClient(from.node) || to.kind !== 'Interface') {
          skip('InterfaceRealization requires a supported BehavioredClassifier and Interface contract.');
          continue;
        }
        kind = 'InterfaceRealization';
        owner = edge.from;
        role = 'interfaceRealization';
      }
    } else if (associationKinds.includes(edge.kind)) {
      if (from.kind === 'Package' || to.kind === 'Package') {
        skip('Association ends require classifier identities; Package is not a classifier.');
        continue;
      }
      kind = 'Association';
    } else {
      skip('This relationship has no selected structural XMI mapping.');
      continue;
    }
    if (edge.sourceQualifiers?.length || edge.targetQualifiers?.length || edge.associationClass)
      diagnose('xmi-structural-features', path, 'Qualifier keys and association-class bindings stay passive in this carrier.',
        'The binary Association retains classifier endpoints; complete end ownership is separate.');
    relationships.push({ edge, index, kind, owner, role });
  }
  const notes = model.nodes.filter(node => node.kind === 'note');
  return { entities, byId, relationships, bindings, notes };
}
