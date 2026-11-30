import type { DiagramNode, GraphDiagram } from './model.js';
import { workflowLaneCells } from './workflow-swimlanes.js';

type Report = (code: string, path: string, message: string, hint?: string) => void;

export function validateWorkflowPartitions(
  diagram: GraphDiagram, lanes: ReadonlySet<string>, nodes: ReadonlyMap<string, DiagramNode>, add: Report,
): void {
  const declarations = diagram.partitionGroups ?? [];
  const groups = new Map(declarations.map(group => [group.id, group]));
  const slices = diagram.nodes.flatMap((node, index) => node.partitionGroup ? [{ node, index }] : []);
  if (!declarations.length && !slices.length) return;
  if (!lanes.size && declarations.length)
    add('partition-group', 'partitionGroups', 'Shared partition groups require an explicit lane arrangement.');
  const cells = workflowLaneCells(diagram.nodes, lanes);
  const localSlices = new Map<string, string[]>();
  for (const { node, index } of slices) {
    const path = `nodes.${index}`;
    const group = groups.get(node.partitionGroup!);
    const parent = nodes.get(node.parent ?? '');
    const root = nodes.get(cells.get(node.id) ?? '');
    if (!group) add('partition-group', path + '.partitionGroup', 'The slice must identify a declared partition group.');
    if ((node.kind !== 'group' && node.kind !== 'swimlane') || lanes.has(node.id))
      add('partition-group', path + '.kind', 'A partition slice needs a lane-local group or swimlane container.');
    // A logical parent's slice already has exactly one lane. Reusing that
    // actual parent retains a distinct containment route within each lane.
    if (!parent || (group?.parent ? parent.partitionGroup !== group.parent : !lanes.has(parent.id)))
      add('partition-group', path + '.parent', 'Use the root lane or the same-lane slice of the logical parent.',
        'Use partitionGroup for shared identity and parent for local ownership.');
    if (node.ports.length) add('partition-group', path + '.ports', 'Shared partition slices do not expose boundary ports.');
    const owned = localSlices.get(node.partitionGroup!) ?? [];
    owned.push(root?.parent ?? node.parent ?? node.id);
    localSlices.set(node.partitionGroup!, owned);
  }
  const encountered = new Set<string>();
  for (const [index, group] of declarations.entries()) {
    const path = `partitionGroups.${index}`;
    if (encountered.has(group.id)) add('partition-group', path + '.id', 'A partition group cannot be declared twice.');
    encountered.add(group.id);
    if (group.parent && !groups.has(group.parent))
      add('partition-group', path + '.parent', 'The parent must identify another partition group.');
    const ancestors = new Set([group.id]);
    for (let next = group.parent; next; next = groups.get(next)?.parent) {
      if (!groups.has(next)) break;
      if (ancestors.has(next)) {
        add('partition-group-cycle', path + '.parent', 'Partition groups must not contain a cycle.');
        break;
      }
      ancestors.add(next);
    }
    if (ancestors.size > 20) add('partition-group-depth', path, 'Partition group nesting exceeds 20 levels.');
    const owners = localSlices.get(group.id) ?? [];
    if (!owners.length) add('partition-group', path, 'A partition group needs at least one lane-local slice.');
    if (new Set(owners).size !== owners.length) add('partition-group', path, 'A partition group can have only one slice per lane.');
  }
}
