import { flowAnchorOrigins } from '../flow-anchors.js';
import type { DiagramEdge, FlowAnchor, FlowJump } from '../model.js';
import { isWorkflowFlow } from '../registry.js';

export type FlowRouteEdge = DiagramEdge & {
  flowTerminals?: [string, string][];
  flowView?: 'flow-jump';
  semanticEdge?: string;
};

const orderingKey = (from: string, to: string) => `${from}\0${to}`;

/**
 * Split only the drawing. OMG UML 2.5.1 §15.2.3.3 defines the ActivityEdge
 * between its two real vertices. The first drawn segment carries captions
 * and the source glyph. Every continuation suppresses intermediate heads,
 * and the last segment carries the actual receiver glyph.
 * https://www.omg.org/spec/UML/2.5.1/PDF
 */
function segment(
  from: string, to: string, flow: DiagramEdge, entry: boolean, landing: boolean,
  terminals: [string, string][] = [[flow.from, flow.to]],
): FlowRouteEdge {
  const head = entry ? flow.endNotation?.source : undefined;
  const tail = landing ? flow.endNotation?.target : undefined;
  const navigation = flow.navigation === undefined ? undefined
    : entry && (flow.navigation === 'source' || flow.navigation === 'both') ? 'source'
    : landing && (flow.navigation === 'target' || flow.navigation === 'both') ? 'target' : 'none';
  return {
    ...(entry && { ...flow, rankConstraint: undefined }),
    from, to, kind: landing ? flow.kind : 'view-connection',
    endNotation: head || tail ? { source: head, target: tail } : undefined,
    navigation,
    style: flow.style, styleClasses: flow.styleClasses,
    ...(entry && flow.id && { semanticEdge: flow.id }),
    flowTerminals: terminals.slice(),
  };
}

export function splitWorkflowShafts(
  authored: readonly DiagramEdge[], ordering: readonly DiagramEdge[], anchors: ReadonlyMap<string, FlowAnchor>,
  jumps: readonly FlowJump[],
): DiagramEdge[] {
  const ordered = new Map(ordering.map(edge => [orderingKey(edge.from, edge.to), edge] as const));
  const successors = new Map<string, FlowAnchor[]>();
  for (const anchor of anchors.values()) {
    for (const id of anchor.after ?? []) {
      if (!anchors.has(id)) continue;
      const list = successors.get(id);
      if (list) list.push(anchor);
      else successors.set(id, [anchor]);
    }
  }
  const edgeById = new Map(authored.flatMap(edge => edge.id ? [[edge.id, edge] as const] : []));
  const bound = new Set(jumps.flatMap(jump => jump.edge ? [edgeById.get(jump.edge)!] : []));
  const candidates = new Map<string, DiagramEdge[]>();
  for (const edge of authored) {
    if (!isWorkflowFlow(edge.kind) || bound.has(edge)) continue;
    const key = orderingKey(edge.from, edge.to);
    const parallel = candidates.get(key);
    if (parallel) parallel.push(edge);
    else candidates.set(key, [edge]);
  }

  const used = new Set(bound);
  const painted = new Map<string, FlowRouteEdge>();
  const paint = (edge: FlowRouteEdge) => {
    const key = orderingKey(edge.from, edge.to);
    const existing = painted.get(key);
    if (existing) existing.flowTerminals!.push(...edge.flowTerminals!);
    else painted.set(key, edge);
  };
  const land = (anchor: FlowAnchor, flow: DiagramEdge, terminals: [string, string][]) => {
    if (!anchor.before) return;
    const continuation = anchor.before;
    const visited = new Set<string>();
    const pending = [anchor];
    for (const position of pending) {
      if (visited.has(position.id)) continue;
      visited.add(position.id);
      const next = successors.get(position.id)?.filter(item => item.before === continuation) ?? [];
      for (const following of next) {
        paint(segment(position.id, following.id, flow, false, false, terminals));
        pending.push(following);
      }
      if (!next.length) paint(segment(position.id, continuation, flow, false, true, terminals));
      else ordered.delete(orderingKey(position.id, continuation));
    }
  };

  for (const anchor of anchors.values()) {
    if (!anchor.before) continue;
    for (const from of anchor.after ?? []) {
      const flow = candidates.get(orderingKey(from, anchor.before))?.find(edge => !used.has(edge));
      if (!flow) continue;
      used.add(flow);
      paint(segment(from, anchor.id, flow, true, false));
      land(anchor, flow, [[flow.from, flow.to]]);
    }
  }
  const transfers: FlowRouteEdge[] = [];
  for (const jump of jumps) {
    const target = anchors.get(jump.to)!;
    const source = anchors.get(jump.from);
    const existing = jump.edge ? edgeById.get(jump.edge) : undefined;
    const origins = existing ? new Set([existing.from]) : flowAnchorOrigins(jump.from, id => anchors.get(id));
    const targetOwner = target.before ?? target.parent ?? target.id;
    const sourceOwners = origins.size ? origins : [source?.parent ?? jump.from];
    const terminals: [string, string][] = [...sourceOwners].map(id => [id, targetOwner]);
    const flow: DiagramEdge = {
      from: jump.from, to: jump.to, kind: 'control-flow', ...existing,
      label: jump.label ?? existing?.label, guard: jump.guard ?? existing?.guard,
      guardDisplay: jump.guardDisplay ?? existing?.guardDisplay, style: jump.style ?? existing?.style,
    };

    // A source alignment label can stand immediately after a decision.
    // Keep the branch data at its real entry, then draw the transfer
    // from the label without a second copy of the caption.
    let led = false;
    if (source && origins.size) {
      const lead = { ...flow, id: undefined };
      const reachable = new Map<string, boolean>();
      const admits = (id: string) => {
        let result = reachable.get(id);
        if (result === undefined) {
          result = [...flowAnchorOrigins(id, key => anchors.get(key))].some(real => origins.has(real));
          reachable.set(id, result);
        }
        return result;
      };
      const pending = [source];
      const visited = new Set<string>();
      for (const position of pending) {
        if (visited.has(position.id)) continue;
        visited.add(position.id);
        for (const from of position.after ?? []) {
          if (!admits(from)) continue;
          const earlier = anchors.get(from);
          if (earlier) pending.push(earlier);
          else led = true;
          paint(segment(from, position.id, lead, !earlier, false, terminals));
        }
      }
    }

    const derived = segment(jump.from, jump.to, flow, !led, !target.before, terminals);
    // Keep the bound identity on the transfer even if its caption was
    // placed earlier at a real source. Comments still address this flow.
    transfers.push({
      ...derived, id: existing?.id, flowView: 'flow-jump', semanticEdge: jump.edge, rankConstraint: existing?.rankConstraint,
    });
    const pair = orderingKey(jump.from, jump.to);
    if (!painted.has(pair)) ordered.delete(pair);
    land(target, flow, terminals);
  }

  return [
    ...authored.filter(edge => !used.has(edge)),
    ...[...ordered].map(([key, edge]) => painted.get(key) ?? edge),
    ...transfers,
  ];
}
