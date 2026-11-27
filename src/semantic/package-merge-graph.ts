/** Version adapters supply identities;this kernel never parses models or draws. */
export interface PackageMergeGraph {
  packages(): readonly string[];
  parent(packageId: string): string | undefined;
  merges(packageId: string): readonly { readonly id: string; readonly target: string }[];
  spend(id: string): void;
  issue(code: string, mergeId: string, related: readonly string[]): Error;
}
/** General PackageMerge constraints1..3;dependencies precede receivers. */
export function packageMergeOrder(graph: PackageMergeGraph): readonly string[] {
  const packages = [...graph.packages()].sort(),
    known = new Set(packages),
    parents = new Map<string, Set<string>>(),
    edges = new Map<string, readonly { readonly id: string; readonly target: string }[]>();
  const ancestors = (id: string) => {
    let found = parents.get(id);
    if (found) return found;
    found = new Set();
    let parent = graph.parent(id);
    while (parent !== undefined) {
      graph.spend(parent);
      if (found.has(parent) || parent === id)
        throw graph.issue('package-merge-parent-cycle', id, [id, parent]);
      if (!known.has(parent)) throw graph.issue('package-merge-parent-unavailable', id, [id, parent]);
      found.add(parent);
      parent = graph.parent(parent);
    }
    parents.set(id, found);
    return found;
  };
  for (const id of packages) {
    graph.spend(id);
    const list = [...graph.merges(id)].sort((a, b) =>
      a.target < b.target ? -1 : a.target > b.target ? 1 : a.id < b.id ? -1 : a.id > b.id ? 1 : 0,
    );
    edges.set(id, list);
    for (const edge of list) {
      graph.spend(edge.id);
      if (!known.has(edge.target))
        throw graph.issue('package-merge-target-unavailable', edge.id, [id, edge.target]);
      if (ancestors(id).has(edge.target))
        throw graph.issue('package-merge-containing-package', edge.id, [id, edge.target]);
      if (ancestors(edge.target).has(id))
        throw graph.issue('package-merge-contained-package', edge.id, [id, edge.target]);
    }
  }
  const state = new Map<string, number>(),
    order: string[] = [];
  for (const root of packages) {
    if (state.has(root)) continue;
    state.set(root, 1);
    const stack = [{ id: root, next: 0 }];
    while (stack.length) {
      const frame = stack[stack.length - 1]!;
      graph.spend(frame.id);
      const list = edges.get(frame.id)!;
      if (frame.next === list.length) {
        state.set(frame.id, 2);
        order.push(frame.id);
        stack.pop();
        continue;
      }
      const edge = list[frame.next++]!;
      graph.spend(edge.id);
      if (state.get(edge.target) === 1)
        throw graph.issue('package-merge-cycle', edge.id, [...stack.map((f) => f.id), edge.target]);
      if (!state.has(edge.target)) {
        state.set(edge.target, 1);
        stack.push({ id: edge.target, next: 0 });
      }
    }
  }
  return Object.freeze(order);
}
