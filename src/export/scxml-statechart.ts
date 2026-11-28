import type { Diagnostic } from '../diagnostics.js';
import type { DiagramEdge, DiagramNode } from '../model.js';

type StateOwner = string | undefined;
type TransitionRow = { edge: DiagramEdge; index: number };

interface StatechartShape {
  readonly vertices: readonly DiagramNode[];
  readonly transitions: readonly TransitionRow[];
  readonly outgoing: ReadonlyMap<string, readonly TransitionRow[]>;
  readonly children: ReadonlyMap<StateOwner, readonly DiagramNode[]>;
  readonly parent: (node: DiagramNode) => StateOwner;
  readonly path: (node: DiagramNode) => string;
  readonly parallel: (node: DiagramNode) => boolean;
}

const historyKinds = new Set(['history', 'deep-history']);
const defaultKinds = new Set(['initial', ...historyKinds]);
const supportedKinds = new Set(['state', 'region', 'final', ...defaultKinds]);

export function portableScxmlEvent(value: string): boolean {
  return /^[A-Za-z0-9_-]+(?:\.[A-Za-z0-9_-]+)*$/.test(value);
}

/**
 * Event-only mapping of W3C SCXML 1.0 §§3.4–3.7, 3.10–3.12.
 * Initial and history targets are checked against their actual compound
 * state before the writer emits a default configuration.
 */
export function inspectStatechart({
  vertices, transitions, outgoing, children, parent, path, parallel,
}: StatechartShape): Diagnostic[] {
  const errors: Diagnostic[] = [];
  const reject = (code: string, path: string, message: string, hint: string) =>
    errors.push({ severity: 'error', code, path, message, hint });
  const nodes = new Map(vertices.map(node => [node.id, node]));
  const initials = new Set<StateOwner>();
  const hasIncoming = new Set(transitions.map(({ edge }) => edge.to));

  function descendant(owner: StateOwner, target: string): boolean {
    let current = nodes.get(target);
    while (current) {
      const container = parent(current);
      if (container === owner) return true;
      current = container === undefined ? undefined : nodes.get(container);
    }
    return false;
  }

  for (const node of vertices) {
    const at = path(node);
    const owner = parent(node);
    const nested = children.get(node.id) ?? [];
    const rows = outgoing.get(node.id) ?? [];
    const defaultRow = rows[0];

    if (!supportedKinds.has(node.kind)) reject(
      'scxml-unsupported', at + '.kind',
      `UML ${node.kind} has no direct statechart-profile mapping.`,
      'Use the diagram profile to preserve this vertex and its UML kind; fork/join/choice/connection-point behavior requires an explicit compilation policy.',
    );
    const opaque = (['body', 'attributes', 'operations', 'constraints'] as const).find(field => node[field].length);
    if (opaque) reject(
      'scxml-behavior', at + '.' + opaque + '.0',
      'State behavior/prose/constraints are opaque and have not been compiled to SCXML actions.',
      'Use the diagram profile, or supply an event-only model. Inkstick does not silently translate prose to executable code.',
    );
    if (parallel(node) && nested.some(child => child.kind !== 'region' && !historyKinds.has(child.kind))) reject(
      'scxml-regions', at, 'Parallel states must contain regions, with optional history markers.',
      'Put ordinary vertices and initial states inside their regions.',
    );
    if (node.kind === 'initial') {
      if (initials.has(owner)) reject('scxml-initial', at, 'A sequential container has more than one initial vertex.',
        'Keep one initial transition per sequential state/region.');
      initials.add(owner);
      if (owner && nodes.has(owner) && parallel(nodes.get(owner)!)) reject(
        'scxml-initial', at + '.parent', 'A parallel state has no single initial branch.',
        'Put each initial vertex inside its own region.',
      );
      if (rows.length !== 1 || !defaultRow) reject(
        'scxml-initial', at, 'An initial vertex needs exactly one outgoing transition.',
        'Connect it to a descendant of its container.',
      );
      else if (!descendant(owner, defaultRow.edge.to)) reject(
        'scxml-initial', `edges.${defaultRow.index}.to`, 'An initial target must be a descendant of its containing state.',
        'Select a child state/region or deeper descendant, outside the initial vertex itself.',
      );
      if (hasIncoming.has(node.id)) reject(
        'scxml-initial', at, 'Initial vertices cannot receive statechart transitions.',
        'Target the state selected by the initial transition.',
      );
    }
    if (node.kind === 'final' && (rows.length || nested.length)) reject(
      'scxml-final', at, 'A statechart final state has no outgoing transitions or child states.',
      'Use an ordinary state for a restartable vertex, or choose the diagram profile.',
    );
    if (historyKinds.has(node.kind)) {
      const container = owner ? nodes.get(owner) : undefined;
      if (container?.kind !== 'state' && container?.kind !== 'region') reject(
        'scxml-history', at + '.parent', 'History must belong to a compound state or region.',
        'Place it inside a state containing ordinary substates.',
      );
      const target = defaultRow ? nodes.get(defaultRow.edge.to) : undefined;
      if (rows.length !== 1 || !defaultRow) reject(
        'scxml-history', at, 'History needs exactly one default transition.',
        'Specify its default child/descendant configuration explicitly.',
      );
      else if (!target || !descendant(owner, target.id) || (node.kind === 'history' && parent(target) !== owner)) reject(
        'scxml-history', `edges.${defaultRow.index}.to`, 'The history default is outside its allowed child/descendant scope.',
        'Shallow history targets an immediate child; deep history targets a descendant.',
      );
    }
  }

  for (const { edge, index } of transitions) {
    const at = 'edges.' + index;
    const from = nodes.get(edge.from);
    const to = nodes.get(edge.to);
    if (edge.guard !== undefined || edge.effect !== undefined) reject(
      'scxml-expression', at, 'Opaque UML guards/effects have no declared SCXML expression language.',
      'Use the diagram profile to preserve them, or compile expressions/actions before requesting the event-only statechart profile.',
    );
    if (from && defaultKinds.has(from.kind) && edge.trigger !== undefined) reject(
      'scxml-initial-event', at, 'Initial/history defaults must not have event labels.',
      'Keep the default transition eventless.',
    );
    if (edge.trigger !== undefined && !portableScxmlEvent(edge.trigger)) reject(
      'scxml-event', at + '.trigger', 'A UML trigger is not a portable literal SCXML event name.',
      'Use nonempty dot-separated ASCII letters/digits, underscores or hyphens, such as draft.approved. Whitespace, prose punctuation and wildcard descriptor compilation require the diagram profile.',
    );
    if (to && defaultKinds.has(to.kind) && from?.id === to.id) reject(
      'scxml-default-cycle', at + '.to', 'A default transition cannot target its own pseudo-state.',
      'Target an ordinary descendant state.',
    );
  }

  for (const node of vertices) {
    const nested = children.get(node.id) ?? [];
    if (!defaultKinds.has(node.kind) && node.kind !== 'final' && !parallel(node) &&
      (node.container || nested.length) && !nested.some(child => ['state', 'region', 'final'].includes(child.kind))) reject(
      'scxml-empty-container', path(node), 'A compound state has no ordinary child state.',
      'Add a child state or final state; use the diagram profile to retain explicit empty UML scope intent as annotations.',
    );
    if (!defaultKinds.has(node.kind)) continue;
    const seen = new Set<string>();
    let current: DiagramNode | undefined = node;
    while (current && defaultKinds.has(current.kind)) {
      if (seen.has(current.id)) {
        reject('scxml-default-cycle', path(node), 'Default pseudo-state transitions form a cycle without reaching an ordinary state.',
          'Choose an ordinary child/descendant as the final default target.');
        break;
      }
      seen.add(current.id);
      const next: string | undefined = outgoing.get(current.id)?.[0]?.edge.to;
      current = next ? nodes.get(next) : undefined;
    }
  }
  return errors;
}
