import type { DiagramNode, QualifiedName } from './model.js';

// Separators can appear inside quoted segments. An encoded segment array
// keeps ["Region.West", "Desk"] separate from ["Region", "West.Desk"].
export function qualifiedNameKey(path: readonly string[]): string {
  return JSON.stringify(path);
}

export function nodeQualifiedName(node: Pick<DiagramNode, 'id' | 'qualifiedName'>): QualifiedName {
  return node.qualifiedName ?? [node.id];
}

function addName(index: Map<string, DiagramNode[]>, name: string, node: DiagramNode): void {
  const entries = index.get(name);
  if (entries) entries.push(node);
  else index.set(name, [node]);
}

/** Index authored node paths for one diagram. UML 2.5.1 §§7.4.3.1–2
 * distinguish qualified and unqualified names. A short lookup can
 * match multiple namespaces, so preserve the diagram order and IDs.
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export class NodeNameIndex {
  private readonly paths = new Map<string, DiagramNode[]>();
  private readonly leaves = new Map<string, DiagramNode[]>();

  constructor(nodes: readonly DiagramNode[]) {
    for (const node of nodes) {
      const path = nodeQualifiedName(node);
      addName(this.paths, qualifiedNameKey(path), node);
      addName(this.leaves, path.at(-1)!, node);
    }
  }

  find(path: readonly string[]): readonly DiagramNode[] {
    return this.paths.get(qualifiedNameKey(path)) ?? [];
  }

  findShort(name: string): readonly DiagramNode[] {
    return this.leaves.get(name) ?? [];
  }
}
