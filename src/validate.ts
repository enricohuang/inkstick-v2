import { DiagramError, type Diagnostic } from './diagnostics.js';
import { DiagramSchema, type Diagram, type GraphDiagram } from './model.js';
import { supportedUmlVersions } from './uml.js';

export interface ValidationResult {
  ok: boolean;
  diagram?: Diagram;
  diagnostics: Diagnostic[];
}

export function validateModel(input: unknown): ValidationResult {
  if (input && typeof input === 'object' && 'umlVersion' in input &&
      typeof input.umlVersion === 'string' && !supportedUmlVersions.some(version => version === input.umlVersion)) {
    return { ok: false, diagnostics: [{
      severity: 'error',
      code: 'unsupported-uml-version',
      path: 'umlVersion',
      message: `UML "${input.umlVersion}" is not implemented in this release.`,
      hint: `Implemented notation subsets: ${supportedUmlVersions.join(', ')}. Keep the declared version; migration requires an explicit, supported adapter.`,
    }] };
  }

  const parsed = DiagramSchema.safeParse(input);
  if (!parsed.success) {
    return { ok: false, diagnostics: parsed.error.issues.map(issue => ({
      severity: 'error', code: 'schema', path: issue.path.join('.') || '$', message: issue.message,
    })) };
  }

  const diagram = parsed.data;
  const diagnostics: Diagnostic[] = [];
  const add = (code: string, path: string, message: string, hint?: string) => {
    diagnostics.push({ severity: 'error', code, path, message, ...(hint && { hint }) });
  };
  const nodeIds = new Set<string>();
  for (const [index, node] of diagram.nodes.entries()) {
    if (nodeIds.has(node.id)) add('duplicate-id', `nodes.${index}.id`, `Duplicate node ID "${node.id}".`);
    nodeIds.add(node.id);
  }

  const edgeIds = new Set<string>();
  for (const [index, edge] of diagram.edges.entries()) {
    const path = `edges.${index}`;
    if (edge.id !== undefined) {
      if (edgeIds.has(edge.id)) add('duplicate-id', `${path}.id`, `Duplicate edge ID "${edge.id}".`);
      edgeIds.add(edge.id);
    }
    for (const end of ['from', 'to'] as const) {
      if (!nodeIds.has(edge[end])) {
        add('unknown-endpoint', `${path}.${end}`, `Unknown node "${edge[end]}".`, 'Declare the node before rendering.');
      }
    }
    if (edge.kind === 'generalization' && edge.from === edge.to) {
      add('self-generalization', path, 'An element cannot generalize itself.');
    }
  }

  if (hasGeneralizationCycle(diagram)) add('generalization-cycle', 'edges', 'Generalization must not contain a cycle.');
  if (!diagram.nodes.length && !diagram.title && !diagram.description && !diagram.emptyView) {
    add('empty-diagram', 'nodes', 'Add at least one node.', 'Use emptyView: true only for an intentional empty graph body.');
  }
  return { ok: diagnostics.length === 0, diagram, diagnostics };
}

export function parseModel(input: unknown): Diagram {
  const result = validateModel(input);
  if (!result.ok || !result.diagram) throw new DiagramError(result.diagnostics);
  return result.diagram;
}

function hasGeneralizationCycle(diagram: GraphDiagram): boolean {
  // UML 2.5.1 §9.9.4.8, no_cycles_in_generalization. Remove every node
  // reachable in topological order so deep valid hierarchies use no call stack.
  const incoming = new Map<string, number>();
  const targets = new Map<string, string[]>();
  for (const { from, to, kind } of diagram.edges) {
    if (kind !== 'generalization') continue;
    if (!incoming.has(from)) incoming.set(from, 0);
    incoming.set(to, (incoming.get(to) ?? 0) + 1);
    const previous = targets.get(from);
    if (previous) previous.push(to);
    else targets.set(from, [to]);
  }

  const ready = [...incoming].filter(([, count]) => count === 0).map(([node]) => node);
  for (let index = 0; index < ready.length; index++) {
    for (const target of targets.get(ready[index]!) ?? []) {
      const count = incoming.get(target)! - 1;
      incoming.set(target, count);
      if (count === 0) ready.push(target);
    }
  }
  return ready.length < incoming.size;
}
