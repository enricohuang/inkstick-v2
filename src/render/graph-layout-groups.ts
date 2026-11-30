import type { ElkNode } from 'elkjs/lib/elk-api.js';
import type { LayoutGroup } from '../model.js';
import { partiallyOverlap } from '../layout-groups.js';

type Group = { index: number; members: Set<string> };
type Unit = { node: ElkNode; members: string[] };

/** PlantUML Class, “Help on layout”, uses together to keep elements
 * close without depicting a new namespace. Project into each measured
 * scope's direct units, then pack nested groups from the inside out.
 * UML 2.5.1 §7.4.3.1 defines namespace membership separately.
 * https://plantuml.com/class-diagram
 * https://www.omg.org/spec/UML/2.5.1/PDF */
export function groupMeasuredAffinities(root: ElkNode, groups: readonly LayoutGroup[] | undefined,
  ids: ReadonlyMap<string, string>, fixedUnits: ReadonlyMap<string, unknown>): Set<string> {
  const wrappers = new Set<string>();
  if (!groups?.some(group => group.members.length > 1)) return wrappers;
  const byId = new Map([[root.id, root]]);
  const parents = new Map<string, string>();
  const scopes = [root];
  for (const scope of scopes) for (const child of scope.children ?? []) {
    scopes.push(child);
    byId.set(child.id, child);
    parents.set(child.id, scope.id);
  }
  const projected = new Map<string, Group[]>();
  groups.forEach(({ members }, index) => {
    const within = new Map<string, Set<string>>();
    for (const id of members) {
      for (let unit = ids.get(id); unit !== undefined;) {
        const owner = parents.get(unit);
        if (owner === undefined) break;
        if (!fixedUnits.has(owner)) {
          const set = within.get(owner) ?? new Set<string>();
          set.add(unit);
          within.set(owner, set);
        }
        unit = owner;
      }
    }
    for (const [owner, members] of within) if (members.size > 1) {
      const requests = projected.get(owner) ?? [];
      requests.push({ index, members });
      projected.set(owner, requests);
    }
  });

  for (const [owner, groups] of projected) {
    const scope = byId.get(owner)!;
    // A projection can overlap even when authored groups used distinct
    // leaves. Apply the same later-wins rule to the measured units.
    for (const [index, group] of groups.entries()) for (const later of groups.slice(index + 1)) {
      if (partiallyOverlap(group.members, later.members)) {
        for (const id of later.members) group.members.delete(id);
      }
    }
    let units: Unit[] = scope.children!.map(node => ({ node, members: [node.id] }));
    for (const { index, members } of groups.sort((a, b) => a.members.size - b.members.size || a.index - b.index)) {
      const selected = new Set(units.filter(unit => unit.members.every(id => members.has(id))));
      if (selected.size < 2) continue;
      const id = `layout-group:${owner}:${index}`;
      const children = [...selected].map(unit => unit.node);
      const wrapped = { node: { id, children, layoutOptions: {
        'elk.algorithm': 'layered', 'elk.edgeRouting': 'ORTHOGONAL', 'elk.padding': '[top=12,left=12,bottom=12,right=12]',
        'elk.spacing.nodeNode': '20', 'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES',
      } }, members: [...selected].flatMap(unit => unit.members) };
      const first = selected.values().next().value!;
      units = units.flatMap(unit => unit === first ? [wrapped] : selected.has(unit) ? [] : [unit]);
      wrappers.add(id);
    }
    scope.children = units.map(unit => unit.node);
  }
  return wrappers;
}
