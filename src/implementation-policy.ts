import type { Diagnostic } from './diagnostics.js';
import type { DiagramNode, GraphDiagram, GraphType, NodeKind } from './model.js';

const structural = new Set<GraphType>(['class', 'object', 'component', 'deployment', 'package']);
const packageable = new Set<NodeKind>([
  'class', 'interface', 'provided-interface', 'required-interface', 'datatype', 'enumeration',
  'component', 'artifact', 'device', 'execution-environment', 'actor', 'usecase', 'package',
]);
const residentKinds = new Set<NodeKind>(['class', 'interface', 'provided-interface', 'datatype', 'enumeration', 'object']);

/** OMG UML 2.5.1 §§19.2–19.3 and §§19.5.4, 19.5.9.
 * A graph's explicit binding retains the displayed unit-to-location direction
 * in §19.2.4. The native Deployment client is the location in §19.5.4. */
export function implementationDiagnostics(diagram: GraphDiagram, nodes: ReadonlyMap<string, DiagramNode>): Diagnostic[] {
  const diagnostics: Diagnostic[] = [];
  const add = (code: string, path: string, message: string, hint: string) => {
    diagnostics.push({ severity: 'error', code, path, message, hint });
  };
  for (const [index, edge] of diagram.edges.entries()) {
    const binding = edge.implementationBinding;
    if (!binding) continue;
    const path = `edges.${index}`;
    const location = `${path}.implementationBinding`;
    const source = nodes.get(edge.from);
    const target = nodes.get(edge.to);
    if (!structural.has(diagram.type) || edge.kind !== 'dependency') {
      add('implementation-binding-notation', location, 'An implementation binding uses Dependency notation in a structural diagram.',
        'Use a dependency edge; the binding supplies its version-specific relation, independently of the caption.');
    }
    if (edge.from === edge.to) {
      add('implementation-binding-self', location, 'An implementation binding cannot bind an element to itself.',
        'Declare distinct unit/resident and destination identities.');
    }
    for (const end of ['from', 'to'] as const) {
      if (edge[end].includes('.')) {
        add('implementation-binding-endpoint', `${path}.${end}`, 'Implementation bindings require element identities, not port endpoints.',
          'Reference the declared Artifact, Component, Node or resident element directly.');
      }
    }
    if (binding.visibility !== undefined && binding.kind !== 'residence') {
      add('implementation-binding-visibility', `${location}.visibility`, 'Residence visibility does not apply to deployment or artifact implementation.',
        'Omit visibility on this binding.');
    }
    if (binding.kind === 'deployment') {
      if (source && source.kind !== 'artifact') {
        add('deployment-unit', `${path}.from`, `UML ${diagram.umlVersion} deploys Artifacts in this resolved subset.`,
          'Use a artifact identity; changing the component glyph does not change the selected UML language.');
      }
      if (target && target.kind !== 'device' && target.kind !== 'execution-environment') {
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
      if (target && !packageable.has(target.kind)) {
        add('artifact-implementation-target', `${path}.to`, 'A modern Manifestation requires a resolved PackageableElement.',
          'Use a Component in UML 1.x, or a supported packageable classifier/Package in UML 2.');
      }
      edge.label ??= '«manifest»';
    } else {
      add('uml-version-feature', location, 'ElementResidence is a UML 1.x association class, not a UML 2 part or Manifestation.',
        'Select UML 1.4/1.5 for residence; model modern parts and artifact manifestations explicitly.');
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
