import type { DiagramNode, GraphDiagram, NodeKind } from './model.js';
import { isStateFrame } from './registry.js';

/** PlantUML State, “Expansion input and output” and “Conditional
 * [choice]”, supply these display markers. A State with one of these
 * outlines keeps its State identity and never introduces an Activity
 * pin or expansion region (UML 2.5.1 §§14.2.3, 16.14.23 and 16.14.33).
 * https://plantuml.com/state-diagram
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export const stateNotations = ['input-pin', 'output-pin', 'expansion-input', 'expansion-output', 'sdl-receive'] as const;
export type StateNotation = typeof stateNotations[number];
export const stateSymbols = ['entry-point', 'exit-point', ...stateNotations] as const;
export type StateSymbol = typeof stateSymbols[number];

type Definition = { kind: NodeKind; source: string; boundary: boolean; side: 'west' | 'east' };
export const stateSymbolDefinitions: Record<StateSymbol, Definition> = {
  'entry-point': { kind: 'entry-point', source: 'entryPoint', boundary: true, side: 'west' },
  'exit-point': { kind: 'exit-point', source: 'exitPoint', boundary: true, side: 'east' },
  'input-pin': { kind: 'state', source: 'inputPin', boundary: true, side: 'west' },
  'output-pin': { kind: 'state', source: 'outputPin', boundary: true, side: 'east' },
  'expansion-input': { kind: 'state', source: 'expansionInput', boundary: true, side: 'west' },
  'expansion-output': { kind: 'state', source: 'expansionOutput', boundary: true, side: 'east' },
  'sdl-receive': { kind: 'state', source: 'sdlreceive', boundary: false, side: 'west' },
};

export function stateSymbol(node: Pick<DiagramNode, 'kind' | 'stateNotation'>): StateSymbol | undefined {
  if (node.stateNotation) return node.stateNotation;
  if (node.kind === 'entry-point' || node.kind === 'exit-point') return node.kind;
}

/** The owner is used for the drawn boundary. Semantic parentage is
 * stored separately and is unchanged by intervening drawing frames. */
export function stateBoundaryOwners({ type, nodes }: Pick<GraphDiagram, 'type' | 'nodes'>): Map<string, string> {
  const owners = new Map<string, string>();
  if (type !== 'state') return owners;
  const byId = new Map(nodes.map(node => [node.id, node]));
  for (const node of nodes) {
    const symbol = stateSymbol(node);
    if (!symbol || !stateSymbolDefinitions[symbol].boundary) continue;
    const visited = new Set<string>();
    for (let parent = node.parent; parent && !visited.has(parent); parent = byId.get(parent)?.parent) {
      const candidate = byId.get(parent);
      if (candidate && (candidate.kind === 'state' || candidate.kind === 'region' || isStateFrame(candidate))) {
        owners.set(node.id, parent);
        break;
      }
      visited.add(parent);
    }
  }
  return owners;
}
