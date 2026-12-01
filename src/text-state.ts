import { withSourceContext, type Diagnostic, type SourceLocation } from './diagnostics.js';
import type { DiagramEdge, DiagramNode } from './model.js';
import { stateBoundaryOwner, stateSymbolDefinitions, stateSymbols, type StateSymbol } from './state-symbols.js';
import type { ClassifierLabels } from './text-classifier-labels.js';
import { clearInlineNodePaint } from './text-state-paint.js';
import { reorderIndexedLocations, type SourceMap } from './text-source.js';

const symbolKinds = new Map<string, DiagramNode['kind']>([
  ['start', 'initial'], ['end', 'final'], ['choice', 'choice'], ['fork', 'fork'],
  ['join', 'join'], ['history', 'history'], ['history*', 'deep-history'],
]);

/** PlantUML State, “Stereotypes full example”, selects the named
 * symbol from the first group. Keep the semantic StateMachine
 * kinds separate from the display labels under UML 2.5.1 §§14.2.4.5–6.
 * https://plantuml.com/state-diagram
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function namedStateMarker(labels: ClassifierLabels | undefined): DiagramNode['kind'] | undefined {
  const first = labels?.groups[0];
  if (!first || labels?.spot && labels.spot.offset === first.contentOffset) return;
  const name = typeof first.label === 'string' ? first.label : first.label.name;
  return symbolKinds.get(name.trim().toLowerCase());
}

export interface StateDisplayDeclaration {
  index: number;
  symbol: StateSymbol;
  location: SourceLocation;
  braces: boolean;
}

/** PlantUML State, “Point”, “Pin”, “Expansion” and “Conditional [choice]”.
 * A single marker selects the outline. Preserve ordinary labels when
 * the declaration carries several groups.
 * https://plantuml.com/state-diagram */
export function stateDisplayMarker(labels: ClassifierLabels | undefined): StateSymbol | undefined {
  if (labels?.groupCount !== 1 || labels.spot) return;
  const label = labels.groups[0]?.label;
  const name = typeof label === 'string' ? label : label?.name;
  return stateSymbols.find(symbol => stateSymbolDefinitions[symbol].source.toLowerCase() === name?.trim().toLowerCase());
}

export function applyStateDisplayDeclarations(
  nodes: readonly DiagramNode[], declarations: ReadonlyMap<DiagramNode, StateDisplayDeclaration>, map: SourceMap, lines: readonly string[],
): Diagnostic[] {
  const results: Diagnostic[] = [];
  const byId = new Map(nodes.map(node => [node.id, node]));
  const parents = new Set(nodes.map(node => node.parent));
  for (const [node, { index, symbol, location, braces }] of declarations) {
    const definition = stateSymbolDefinitions[symbol];
    // Ownership is settled after the last declaration. A later substate
    // makes this a composite regardless of the earlier display marker
    // (UML 2.5.1 §14.2.3.4.1, Kinds of States).
    // https://www.omg.org/spec/UML/2.5.1/PDF
    if (parents.has(node.id)) {
      results.push(withSourceContext({ severity: 'warning', code: 'text-state-symbol-noop', path: '$', location,
        message: 'A composite state retains ordinary box notation; its symbol stereotype has no displayed effect.',
        hint: 'Put the symbol on a separate leaf inside the containing state.' }, lines));
      continue;
    }
    if (definition.boundary && (braces || !stateBoundaryOwner(node, byId))) {
      results.push(withSourceContext({ severity: 'error', code: 'text-syntax', path: '$', location,
        message: braces ? 'A boundary symbol does not accept an empty brace body.' : 'A state boundary symbol needs a containing state or frame.',
        hint: braces ? 'Declare the leaf without braces inside a composite state.'
          : 'Declare the symbol inside state Machine { ... } or frame Panel { ... }; its alias remains available to external transitions.' }, lines));
      break;
    }
    node.kind = definition.kind;
    const path = 'nodes.' + index;
    map[path + '.kind'] = location;
    if (symbol !== 'entry-point' && symbol !== 'exit-point') {
      node.stateNotation = symbol;
      map[path + '.stateNotation'] = location;
    }
    delete node.container;
    delete map[path + '.container'];
    // Native PlantUML 1.2026.8 applies the source background to pins,
    // points and expansion strips. Their border and the SDL outline use
    // stencil paint. Explicit canonical JSON styles remain available.
    const noop = (message: string, hint: string) => results.push(withSourceContext({
      severity: 'warning', code: 'text-state-symbol-noop', path: '$', location: map[path + '.style'] ?? location, message, hint,
    }, lines));
    if (symbol === 'sdl-receive' && (node.style || node.headerTextStyle)) {
      noop('Inline paint has no native effect on the receive stencil.', 'Use canonical JSON paint for a custom receive view.');
      clearInlineNodePaint(node, path, map);
    } else if (definition.boundary && node.style) {
      const borderFields = ['color', 'strokeGradient', 'line'] as const;
      if (borderFields.some(field => node.style![field] !== undefined)) noop(
        'Inline border settings have no native effect on this boundary symbol.', 'Use canonical JSON to give the boundary symbol a custom border.');
      for (const field of borderFields) {
        delete node.style[field];
        delete map[path + '.style.' + field];
      }
    }
  }
  return results;
}

export function anonymousStateVertex(token: string, end: 'from' | 'to'):
  'initial' | 'final' | 'history' | 'deep-history' | undefined {
  switch (token.toUpperCase()) {
    case '[*]': return end === 'from' ? 'initial' : 'final';
    case '[H]': return 'history';
    case '[H*]': return 'deep-history';
  }
}

/** PlantUML State, “Change head or tail of arrow line”, puts x and o
 * outside the directed shaft. The State lexer retains o as an alias
 * when it begins the target token.
 * https://plantuml.com/state-diagram */
export function stateTransitionAdornments(token: string): {
  arrow: string; shaftOffset: number; decorations: Pick<DiagramEdge, 'sourceDecoration' | 'targetDecoration'>;
} | undefined {
  const shaftOffset = Number(token.startsWith('x-'));
  const circle = token.endsWith('>o');
  if ((!shaftOffset && !circle) || token[shaftOffset] !== '-') return;
  const arrow = token.slice(shaftOffset, circle ? -1 : undefined);
  if (!arrow.endsWith('>')) return;
  return { arrow, shaftOffset, decorations: {
    ...(shaftOffset > 0 && { sourceDecoration: 'circled-cross' }),
    ...(circle && { targetDecoration: 'circle' }),
  } };
}

export type QualifiedStateHistory = { owner: string; depth: 'shallow' | 'deep'; offset: number };

export function qualifiedStateHistory(token: string): QualifiedStateHistory | undefined {
  const suffix = /\[h(\*)?\]$/i.exec(token);
  if (!suffix?.index) return;
  return { owner: token.slice(0, suffix.index), depth: suffix[1] ? 'deep' : 'shallow', offset: suffix.index };
}

const historyKind = (kind: DiagramNode['kind']): boolean => kind === 'history' || kind === 'deep-history';

const historyScope = (node: DiagramNode): string => JSON.stringify([node.parent, node.kind]);

/** PlantUML State, “History [[H], [H*]]” uses one anonymous symbol
 * of each depth in a scope. Match a distinct explicitly named symbol in
 * that scope after declarations finish. UML 2.5.1 §§14.2.3.4.4 and
 * 14.2.4.6 describe shallow and deep History pseudostates.
 * https://plantuml.com/state-diagram
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function useNamedStateHistory(
  nodes: readonly DiagramNode[], edges: readonly DiagramEdge[], inferred: ReadonlySet<number>,
): Set<number> {
  const discarded = new Set<number>();
  if (!inferred.size) return discarded;
  const named = new Map<string, DiagramNode>();
  for (const [index, node] of nodes.entries()) {
    if (inferred.has(index) || !historyKind(node.kind)) continue;
    const scope = historyScope(node);
    if (!named.has(scope)) named.set(scope, node);
  }
  const replacements = new Map<string, string>();
  for (const index of inferred) {
    const vertex = nodes[index]!;
    const replacement = named.get(historyScope(vertex));
    if (!replacement) continue;
    replacements.set(vertex.id, replacement.id);
    discarded.add(index);
  }
  if (replacements.size) for (const edge of edges) {
    edge.from = replacements.get(edge.from) ?? edge.from;
    edge.to = replacements.get(edge.to) ?? edge.to;
  }
  return discarded;
}

const transition = /^([^[/]*?)(?:\s*\[([^\]]*)\])?(?:\s*\/\s*(.*))?$/;

/** UML 2.5.1 §14.2.4.8 distinguishes the trigger, guard and effect. */
export function stateTransition(caption: string | undefined): Pick<DiagramEdge, 'trigger' | 'guard' | 'effect'> {
  if (!caption) return {};
  const fields = transition.exec(caption);
  if (!fields) return { trigger: caption };
  const trigger = fields[1]?.trim();
  const guard = fields[2]?.trim();
  const effect = fields[3]?.trim();
  return { ...(trigger && { trigger }), ...(guard && { guard }), ...(effect && { effect }) };
}

export function orderStateNodes(
  nodes: readonly DiagramNode[], declarations: ReadonlySet<number>, sourceMap: SourceMap, discarded: ReadonlySet<number>,
): DiagramNode[] {
  // Explicit States and visual frames precede inferred vertices. Keep the
  // inferred vertices and their generated IDs in source order.
  const order = [...declarations, ...Array.from(nodes.keys()).filter(index => !declarations.has(index) && !discarded.has(index))];
  reorderIndexedLocations(sourceMap, 'nodes', order);
  return order.map(index => nodes[index]!);
}
