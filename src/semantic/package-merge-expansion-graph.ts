/**
 * UML 2.5.1 §§12.2.3.2–12.2.3.3 combine matched nodes and copy
 * unmatched ones in the receiving context. The adapter provides the
 * namespace-aware key and metatype-specific transformation.
 */
export interface PackageMergeSourceNode {
  readonly id: string;
  readonly metatype: string;
  readonly name?: string;
  readonly children: readonly { readonly role: string; readonly target: string }[];
  readonly merges: readonly string[];
}
export interface PackageMergeCopyNode {
  readonly origins: readonly string[];
  readonly metatype: string;
  readonly name?: string;
  readonly children: readonly { readonly role: string; readonly node: PackageMergeCopyNode }[];
}
export interface PackageMergeExpansionGraph {
  node(id: string): PackageMergeSourceNode;
  /** Namespace-aware matching keys;undefined means physical identity only. */
  matchKey(node: PackageMergeCopyNode): string | undefined;
  /** Check selected metatype rules;return owned roles replaced by synthesis. */
  combine(
    receiving: PackageMergeCopyNode,
    merged: PackageMergeCopyNode,
    packageRoot: boolean,
  ): readonly string[];
  spend(id: string): void;
  issue(code: string, id: string, related: readonly string[]): Error;
}
/** Also used by contextual metatype correspondence after the initial tree plan. */
export function combinePackageMergeCopyNodes(
  graph: PackageMergeExpansionGraph,
  a: PackageMergeCopyNode,
  b: PackageMergeCopyNode,
  packageRoot = false,
): PackageMergeCopyNode {
  graph.spend(a.origins[0]!);
  if (a.origins.length === b.origins.length && a.origins.every((id) => b.origins.includes(id))) return a;
  // A metatype-specific rule can synthesize a role (such as multiplicity).
  // Its source children must be excluded from the structural merge.
  const skip = graph.combine(a, b, packageRoot),
    out = [...a.children.filter((e) => !skip.includes(e.role))];
  for (const edge of b.children.filter((e) => !skip.includes(e.role))) {
    graph.spend(edge.node.origins[0]!);
    const key = graph.matchKey(edge.node),
      candidates = out.flatMap((r, i) =>
        r.node.origins.some((id) => edge.node.origins.includes(id)) ||
        (key !== undefined && key === graph.matchKey(r.node))
          ? [i]
          : [],
      );
    if (candidates.length > 1)
      throw graph.issue(
        'package-merge-ambiguous-match',
        edge.node.origins[0]!,
        candidates.flatMap((i) => out[i]!.node.origins),
      );
    if (!candidates.length) {
      out.push(edge);
      continue;
    }
    const i = candidates[0]!,
      old = out[i]!;
    if (old.role !== edge.role)
      throw graph.issue('package-merge-ownership-role-conflict', old.node.origins[0]!, edge.node.origins);
    out[i] = Object.freeze({
      role: old.role,
      node: combinePackageMergeCopyNodes(graph, old.node, edge.node),
    });
  }
  return Object.freeze({
    origins: Object.freeze([...new Set([...a.origins, ...b.origins])]),
    metatype: a.metatype,
    ...(a.name === undefined ? {} : { name: a.name }),
    children: Object.freeze(out),
  });
}
/**
 * Cache each completed source plan for the duration of the query.
 * A dependency used by multiple packages retains its qualified origin.
 */
export function expandPackageMergeTree(
  graph: PackageMergeExpansionGraph,
  root: string,
): PackageMergeCopyNode {
  const cache = new Map<string, PackageMergeCopyNode>(),
    active = new Set<string>();
  const visit = (id: string): PackageMergeCopyNode => {
    graph.spend(id);
    const hit = cache.get(id);
    if (hit) return hit;
    if (active.size >= 256) throw graph.issue('package-merge-expansion-depth-exhausted', id, []);
    if (active.has(id)) throw graph.issue('package-merge-expansion-cycle', id, []);
    active.add(id);
    const n = graph.node(id);
    let result: PackageMergeCopyNode = Object.freeze({
      origins: Object.freeze([id]),
      metatype: n.metatype,
      ...(n.name === undefined ? {} : { name: n.name }),
      children: Object.freeze(
        n.children.map((e) => Object.freeze({ role: e.role, node: visit(e.target) })),
      ),
    });
    for (const target of n.merges)
      result = combinePackageMergeCopyNodes(graph, result, visit(target), true);
    active.delete(id);
    cache.set(id, result);
    return result;
  };
  return visit(root);
}
