import type { DiagramEdge, FlowAnchor } from '../model.js';

export type FlowRouteEdge = DiagramEdge & {
  flowTerminals?: [string, string][];
  semanticEdge?: string;
};

const orderingKey = (from: string, to: string) => `${from}\0${to}`;
const isFlow = ({ kind }: DiagramEdge) => kind === 'control-flow' || kind === 'object-flow';

/**
 * Split only the drawing. OMG UML 2.5.1 §15.2.3.3 defines the ActivityEdge
 * between its two real vertices. The first drawn segment carries captions
 * and the source glyph. Every continuation suppresses intermediate heads,
 * and the last segment carries the actual receiver glyph.
 * https://www.omg.org/spec/UML/2.5.1/PDF
 */
function segment(
  from: string, to: string, flow: DiagramEdge, entry: boolean, landing: boolean,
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
    flowTerminals: [[flow.from, flow.to]],
  };
}

export function splitWorkflowShafts(
  authored: readonly DiagramEdge[], ordering: readonly DiagramEdge[], anchors: ReadonlyMap<string, FlowAnchor>,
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
  const candidates = new Map<string, DiagramEdge[]>();
  for (const edge of authored) {
    if (!isFlow(edge)) continue;
    const key = orderingKey(edge.from, edge.to);
    const parallel = candidates.get(key);
    if (parallel) parallel.push(edge);
    else candidates.set(key, [edge]);
  }

  const used = new Set<DiagramEdge>();
  const painted = new Map<string, FlowRouteEdge>();
  const paint = (edge: FlowRouteEdge) => {
    const key = orderingKey(edge.from, edge.to);
    const existing = painted.get(key);
    if (existing) existing.flowTerminals!.push(...edge.flowTerminals!);
    else painted.set(key, edge);
  };
  for (const anchor of anchors.values()) {
    if (!anchor.before) continue;
    for (const from of anchor.after ?? []) {
      const flow = candidates.get(orderingKey(from, anchor.before))?.find(edge => !used.has(edge));
      if (!flow) continue;
      used.add(flow);
      paint(segment(from, anchor.id, flow, true, false));
      const visited = new Set<string>();
      const pending = [anchor];
      for (const position of pending) {
        if (visited.has(position.id)) continue;
        visited.add(position.id);
        const next = successors.get(position.id)?.filter(item => item.before === flow.to) ?? [];
        for (const continuation of next) {
          paint(segment(position.id, continuation.id, flow, false, false));
          pending.push(continuation);
        }
        if (!next.length) paint(segment(position.id, flow.to, flow, false, true));
        else ordered.delete(orderingKey(position.id, flow.to));
      }
    }
  }
  return [
    ...authored.filter(edge => !used.has(edge)),
    ...[...ordered].map(([key, edge]) => painted.get(key) ?? edge),
  ];
}
