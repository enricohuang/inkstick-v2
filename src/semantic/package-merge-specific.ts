import {
  combinePackageMergeCopyNodes,
  type PackageMergeCopyNode,
  type PackageMergeExpansionGraph,
} from './package-merge-expansion-graph.js';
export interface PackageMergeSpecificAccess {
  is(id: string, type: string): boolean;
  scalar(id: string, field: string): unknown;
  refs(id: string, field: string): readonly string[];
  owner(id: string): string | undefined;
  spend(id: string): void;
  issue(code: string, id: string, related: readonly string[], invalid?: boolean): Error;
  /** Version adapters may resolve anonymous native ends without inventing names. */
  associationEndCorrespondence?(
    receivingEnds: readonly string[],
    mergedEnd: string,
    resolve: (id: string) => PackageMergeCopyNode | undefined,
  ): string | undefined;
  /** Opt-in native matching after classifier copies have coalesced. */
  associationMatchKey?(
    node: PackageMergeCopyNode,
    resolve: (id: string) => PackageMergeCopyNode | undefined,
  ): string | undefined;
  checkAssociationEnd?(receiving: string, merged: string): void;
}
/** Contextual operations and association ends cannot be matched by global source
 * names. Resolve their correspondence within the actual resulting namespace. */
// UML 2.5.1 §§12.2.3.5–12.2.3.9 refine matching for the specific metatypes.
// Keep their signature and end correspondence within the copied context.
export function normalizePackageMergeSpecifics(
  root: PackageMergeCopyNode,
  graph: PackageMergeExpansionGraph,
  a: PackageMergeSpecificAccess,
): PackageMergeCopyNode {
  type Scope = { node: PackageMergeCopyNode; parent?: Scope; index: Map<string, PackageMergeCopyNode[]> };
  const index = (node: PackageMergeCopyNode): Map<string, PackageMergeCopyNode[]> => {
    const result = new Map<string, PackageMergeCopyNode[]>();
    const queue = [node];
    for (let at = 0; at < queue.length; at++) {
      const n = queue[at]!;
      a.spend(n.origins[0]!);
      for (const id of n.origins) result.set(id, [...(result.get(id) ?? []), n]);
      queue.push(...n.children.map((e) => e.node));
    }
    return result;
  };
  const target = (id: string, scope: Scope): PackageMergeCopyNode | undefined => {
    for (let s: Scope | undefined = scope; s; s = s.parent) {
      a.spend(id);
      const candidates = s.index.get(id);
      if (candidates?.length === 1) return candidates[0];
      if (candidates && candidates.length > 1)
        throw a.issue('package-merge-specific-type-context-ambiguous', id, []);
    }
    return undefined;
  };
  const visit = (node: PackageMergeCopyNode, parent?: Scope): PackageMergeCopyNode => {
    const scope: Scope = { node, parent, index: index(node) },
      children = node.children.map((e) => ({ ...e, node: visit(e.node, scope) })),
      out: typeof children = [];
    for (const edge of children) {
      if (a.associationMatchKey && a.is(edge.node.origins[0]!, 'Association')) {
        const signature = (n: PackageMergeCopyNode) =>
          a.associationMatchKey!(n, (id) => target(id, scope));
        const sig = signature(edge.node),
          matches =
            sig === undefined
              ? []
              : out.flatMap((r, i) =>
                  a.is(r.node.origins[0]!, 'Association') && signature(r.node) === sig ? [i] : [],
                );
        if (matches.length > 1)
          throw a.issue(
            'package-merge-ambiguous-association',
            edge.node.origins[0]!,
            matches.flatMap((i) => out[i]!.node.origins),
            true,
          );
        if (!matches.length) {
          out.push(edge);
          continue;
        }
        const i = matches[0]!;
        if (out[i]!.role !== edge.role)
          throw a.issue(
            'package-merge-ownership-role-conflict',
            edge.node.origins[0]!,
            out[i]!.node.origins,
          );
        out[i] = {
          role: out[i]!.role,
          node: combinePackageMergeCopyNodes(graph, out[i]!.node, edge.node),
        };
        continue;
      }
      if (!a.is(edge.node.origins[0]!, 'Operation') || !edge.node.name) {
        out.push(edge);
        continue;
      }
      const signature = (n: PackageMergeCopyNode) => {
        const id = n.origins[0]!;
        return JSON.stringify([
          n.metatype,
          n.name,
          a
            .refs(id, 'ownedParameter')
            .filter((p) => a.scalar(p, 'direction') !== 'return')
            .map((p) =>
              a.refs(p, 'type').map((t) => {
                const copy = target(t, scope);
                return copy ? JSON.stringify(copy.origins) : t;
              }),
            ),
        ]);
      };
      const sig = signature(edge.node),
        matches = out.flatMap((r, i) =>
          a.is(r.node.origins[0]!, 'Operation') && signature(r.node) === sig ? [i] : [],
        );
      if (matches.length > 1)
        throw a.issue(
          'package-merge-ambiguous-operation',
          edge.node.origins[0]!,
          matches.flatMap((i) => out[i]!.node.origins),
          true,
        );
      if (!matches.length) {
        out.push(edge);
        continue;
      }
      const i = matches[0]!;
      if (a.owner(out[i]!.node.origins[0]!) === a.owner(edge.node.origins[0]!))
        throw a.issue(
          'package-merge-ambiguous-operation',
          edge.node.origins[0]!,
          out[i]!.node.origins,
          true,
        );
      out[i] = { role: out[i]!.role, node: combinePackageMergeCopyNodes(graph, out[i]!.node, edge.node) };
    }
    return Object.freeze({ ...node, children: Object.freeze(out) });
  };
  let tree = visit(root);
  // Binary association matching may combine a merged class-owned end with an
  // association-owned receiving end. Move only the copied occurrence.
  const normalize = (node: PackageMergeCopyNode): PackageMergeCopyNode => {
    const replacements = new Map<PackageMergeCopyNode, PackageMergeCopyNode>(),
      removed = new Set<PackageMergeCopyNode>();
    const walk = (association: PackageMergeCopyNode, parent?: Scope): void => {
      const scope: Scope = { node: association, parent, index: index(association) };
      a.spend(association.origins[0]!);
      for (const child of association.children) walk(child.node, scope);
      if (!a.is(association.origins[0]!, 'Association') || association.origins.length < 2) return;
      const first = association.origins[0]!,
        receiving = a.refs(first, 'memberEnd');
      for (const merged of association.origins.slice(1))
        for (const end of a.refs(merged, 'memberEnd')) {
          const name = a.scalar(end, 'name'),
            match = receiving.filter((r) => a.scalar(r, 'name') === name);
          const selected = a.associationEndCorrespondence?.(receiving, end, (id) => target(id, scope));
          if (
            a.associationEndCorrespondence
              ? selected === undefined || !receiving.includes(selected)
              : typeof name !== 'string' || !name.length || match.length !== 1
          )
            throw a.issue('package-merge-association-end-correspondence-unavailable', end, receiving);
          const receiver = selected ?? match[0]!;
          a.checkAssociationEnd?.(receiver, end);
          const r = target(receiver, scope),
            m = target(end, scope);
          if (!r || !m)
            throw a.issue('package-merge-association-end-context-unavailable', end, [receiver]);
          const receiverCopy = replacements.get(r) ?? r,
            mergedCopy = replacements.get(m) ?? m;
          if (receiverCopy === mergedCopy || receiverCopy.origins.includes(end)) continue;
          const receivingOwner = a.owner(receiver),
            mergedOwner = a.owner(end);
          if (receivingOwner === first) {
            // An explicit native correspondence also pairs anonymous association-owned
            // ends, which cannot have coalesced through the initial name-only plan.
            replacements.set(r, combinePackageMergeCopyNodes(graph, receiverCopy, mergedCopy));
            removed.add(m);
          } else if (receivingOwner !== first && mergedOwner !== merged) {
            // Classifier-owned ends ordinarily coalesce during their Classifier merge.
            // Different owning classifiers need their own defined transfer semantics.
            throw a.issue('package-merge-association-class-owner-correspondence-unavailable', receiver, [
              end,
            ]);
          }
        }
    };
    walk(node);
    const rewrite = (n: PackageMergeCopyNode): PackageMergeCopyNode => {
      const replacement = replacements.get(n) ?? n;
      return Object.freeze({
        ...replacement,
        children: Object.freeze(
          replacement.children
            .filter((e) => !removed.has(e.node))
            .map((e) => ({ ...e, node: rewrite(e.node) })),
        ),
      });
    };
    return rewrite(node);
  };
  tree = normalize(tree);
  return tree;
}
/** Stable topological union for ordered native Enumeration literals. */
export function mergePackageOrderedSequence<T>(
  sequences: readonly (readonly T[])[],
  key: (value: T) => string,
  spend: () => void,
  conflict: () => Error,
): readonly T[] {
  const values = new Map<string, T>(),
    rank = new Map<string, number>(),
    edges = new Map<string, Set<string>>(),
    incoming = new Map<string, number>();
  for (const sequence of sequences) {
    let previous: string | undefined;
    for (const value of sequence) {
      spend();
      const id = key(value);
      if (!values.has(id)) {
        rank.set(id, rank.size);
        values.set(id, value);
        edges.set(id, new Set());
        incoming.set(id, 0);
      }
      if (previous !== undefined && previous !== id && !edges.get(previous)!.has(id)) {
        edges.get(previous)!.add(id);
        incoming.set(id, incoming.get(id)! + 1);
      }
      previous = id;
    }
  }
  const ready = [...values.keys()].filter((id) => incoming.get(id) === 0),
    result: T[] = [];
  while (ready.length) {
    spend();
    ready.sort((a, b) => rank.get(a)! - rank.get(b)!);
    const id = ready.shift()!;
    result.push(values.get(id)!);
    for (const next of edges.get(id)!) {
      incoming.set(next, incoming.get(next)! - 1);
      if (incoming.get(next) === 0) ready.push(next);
    }
  }
  if (result.length !== values.size) throw conflict();
  return Object.freeze(result);
}
