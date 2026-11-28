import type { Diagnostic } from './diagnostics.js';
import type { DiagramNode, GraphDiagram, GraphInput, GraphType, NodeKind } from './model.js';

export interface ImplementationPolicy {
  readonly component: 'implementation-container' | 'encapsulated-classifier';
  readonly node: 'Node' | 'Device';
  readonly deploymentSource: 'component' | 'artifact';
  readonly artifactImplementation: 'component-association' | 'manifestation';
  readonly residence: boolean;
}

export const legacyImplementationPolicy: ImplementationPolicy = {
  component: 'implementation-container', node: 'Node', deploymentSource: 'component',
  artifactImplementation: 'component-association', residence: true,
};
export const modernImplementationPolicy: ImplementationPolicy = {
  component: 'encapsulated-classifier', node: 'Device', deploymentSource: 'artifact',
  artifactImplementation: 'manifestation', residence: false,
};

const structural = new Set<GraphType>(['class', 'object', 'component', 'deployment', 'package']);
const packageable = new Set<NodeKind>([
  'class', 'association-class', 'interface', 'provided-interface', 'required-interface', 'datatype', 'enumeration',
  'component', 'artifact', 'device', 'execution-environment', 'actor', 'usecase', 'package',
]);
const residentKinds = new Set<NodeKind>([
  'class', 'interface', 'provided-interface', 'datatype', 'enumeration', 'object', 'association', 'association-class',
]);

/** OMG UML 1.4 and 1.5 §§2.5.2.2, 2.5.2.12, 2.5.2.18 and 2.5.2.29
 * define Component deployment, Artifact implementation and ElementResidence.
 * OMG UML 2.5.1 §§19.2–19.3 and §§19.5.4, 19.5.9.
 * A graph's explicit binding retains the displayed unit-to-location direction
 * in §19.2.4. The native Deployment client is the location in §19.5.4. */
export function implementationDiagnostics(
  diagram: GraphDiagram, nodes: ReadonlyMap<string, DiagramNode>, policy: ImplementationPolicy,
): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const add = (code: string, path: string, message: string, hint: string) => {
    diagnostics.push({ severity: 'error', code, path, message, hint });
  };
  const legacy = policy.residence;
  const bindings = new Set<string>();
  if (legacy) {
    for (const [index, node] of diagram.nodes.entries()) {
      if (node.kind === 'component' && (node.attributes.length || node.operations.length)) {
        add('component-legacy-feature', `nodes.${index}`, 'A UML 1.x Component has no Features of its own.',
          'Put typed members on a resident Class or Interface; literal description sections and body prose remain display data.');
      }
    }
  }
  for (const [index, edge] of diagram.edges.entries()) {
    const binding = edge.implementationBinding;
    if (!binding) continue;
    const path = `edges.${index}`;
    const location = `${path}.implementationBinding`;
    const source = nodes.get(edge.from);
    const target = nodes.get(edge.to);
    if (legacy) {
      const identity = JSON.stringify([binding.kind, edge.from, edge.to]);
      if (bindings.has(identity)) {
        add('implementation-binding-duplicate', location, 'A legacy meta-association cannot declare the same unit/resident and destination twice.',
          'Keep one explicit binding; additional displayed arrows can use ordinary Dependency captions.');
      }
      bindings.add(identity);
    }
    if (!structural.has(diagram.type) || edge.kind !== 'dependency') {
      add('implementation-binding-notation', location, 'An implementation binding uses Dependency notation in a structural diagram.',
        'Use a dependency edge; the binding supplies its version-specific relation, independently of the caption.');
    }
    if (edge.from === edge.to) {
      add('implementation-binding-self', location, 'An implementation binding cannot bind an element to itself.',
        'Declare distinct unit/resident and destination identities.');
    }
    for (const end of ['from', 'to'] as const) {
      if (edge[end].includes('.') && !nodes.has(edge[end])) {
        add('implementation-binding-endpoint', `${path}.${end}`, 'Implementation bindings require element identities, not port endpoints.',
          'Reference the declared Artifact, Component, Node or resident element directly.');
      }
    }
    if (binding.visibility !== undefined && binding.kind !== 'residence') {
      add('implementation-binding-visibility', `${location}.visibility`, 'Residence visibility does not apply to deployment or artifact implementation.',
        'Omit visibility on this binding.');
    }
    if (binding.kind === 'deployment') {
      if (source && source.kind !== policy.deploymentSource) {
        add('deployment-unit', `${path}.from`, `UML ${diagram.umlVersion} deploys ${legacy ? 'Components' : 'Artifacts'} in this resolved subset.`,
          `Use a ${policy.deploymentSource} identity; changing the component glyph does not change the selected UML language.`);
      }
      if (target && target.kind !== 'device' && (legacy || target.kind !== 'execution-environment')) {
        add('deployment-location', `${path}.to`, 'The deployment destination must be a resolved Node identity.',
          'Use device for a legacy Node, or device/execution-environment in a modern profile. Instance deployment is outside this subset.');
      }
      // Apply defaults on the validated clone, leaving visual containment,
      // dependency captions authored by the caller, and the source data intact.
      edge.label ??= '«deploy»';
    } else if (binding.kind === 'implementation') {
      if (source && source.kind !== 'artifact') {
        add('artifact-implementation-source', `${path}.from`, 'Artifact implementation requires an Artifact identity.',
          'Reference the Artifact that embodies the represented element.');
      }
      if (target && (legacy ? target.kind !== 'component' : !packageable.has(target.kind))) {
        add('artifact-implementation-target', `${path}.to`,
          legacy ? 'A legacy Artifact implements a Component.' : 'A modern Manifestation requires a resolved PackageableElement.',
          'Use a Component in UML 1.x, or a supported packageable classifier/Package in UML 2.');
      }
      edge.label ??= legacy ? '«implement»' : '«manifest»';
    } else {
      if (legacy) binding.visibility ??= 'public';
      else {
        add('uml-version-feature', location, 'ElementResidence is a UML 1.x association class, not a UML 2 part or Manifestation.',
          'Select UML 1.4/1.5 for residence; model modern parts and artifact manifestations explicitly.');
      }
      if (source && !residentKinds.has(source.kind)) {
        add('component-resident', `${path}.from`, 'This element has no supported legacy residence role.',
          'Use a Class, Interface, DataType, Enumeration, Object or Association identity. Artifact implementation and nested Components have different bindings.');
      }
      if (target && target.kind !== 'component') {
        add('component-residence-container', `${path}.to`, 'ElementResidence requires a Component container.',
          'Reference a Component; a Package or Node does not supply this role.');
      }
      if (binding.visibility === 'package') {
        add('component-residence-visibility', `${location}.visibility`, 'ElementResidence permits public, protected or private visibility; package visibility belongs to ElementOwnership.',
          'Choose residence visibility independently of namespace visibility.');
      }
      edge.label ??= '«reside»';
    }
  }
  return diagnostics;
}

type Placement = Pick<GraphInput, 'nodes' | 'edges' | 'type'> & { umlVersion?: string };

/** UML 1.4/1.5 §§3.97.2 and 3.98.2 allow nesting to display explicit
 * implementation roles. Lower builder and text nesting once. JSON parent
 * is a layout field and JSON validation must preserve it independently. */
export function lowerLegacyImplementationPlacement<T extends Placement>(input: T): {
  input: T;
  appended: { edge: number; node: number }[];
} {
  const appended: { edge: number; node: number }[] = [];
  if ((input.umlVersion !== '1.4' && input.umlVersion !== '1.5') || !structural.has(input.type))
    return { input, appended };

  const edges = [...input.edges ?? []];
  const nodes = new Map(input.nodes.map(node => [node.id, node]));
  for (const [index, child] of input.nodes.entries()) {
    let parent = child.parent;
    const seen = new Set<string>();
    while (parent && !seen.has(parent)) {
      seen.add(parent);
      const owner = nodes.get(parent);
      if (!owner) break;
      if (owner.kind === 'group') {
        parent = owner.parent;
        continue;
      }
      // A visual group is transparent. A namespace or different semantic
      // container is a boundary, even if a Component is farther outside it.
      const binding = owner.kind === 'device' && child.kind === 'component' ? 'deployment'
        : owner.kind === 'component' && child.kind === 'artifact' ? 'implementation'
        : owner.kind === 'component' && residentKinds.has(child.kind) ? 'residence' : undefined;
      if (binding && !edges.some(edge =>
        edge.from === child.id && edge.to === owner.id && edge.implementationBinding?.kind === binding)) {
        appended.push({ edge: edges.length, node: index });
        edges.push({
          from: child.id, to: owner.id, kind: 'dependency', label: '', style: { hidden: true },
          implementationBinding: { kind: binding, ...(binding === 'residence' && { visibility: 'public' }) },
        });
      } else if (owner.kind === 'component' && child.kind === 'component' && !edges.some(edge =>
        edge.from === owner.id && edge.to === child.id && edge.kind === 'composition')) {
        appended.push({ edge: edges.length, node: index });
        edges.push({ from: owner.id, to: child.id, kind: 'composition', style: { hidden: true } });
      }
      break;
    }
  }
  return { input: appended.length ? { ...input, edges } : input, appended };
}
