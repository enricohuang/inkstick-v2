import type { ElkNode } from 'elkjs/lib/elk-api.js';
import type { GraphDiagram } from '../model.js';
import type { NoteSide } from './graph-note-pointers.js';
import { routeMeasuredEdges } from './measured-edge-routes.js';

interface Unit { id: string; target: string; side: NoteSide }
const sideGap = 40;
const noteGap = 24;

/** A note reserves a place beside its target without changing either
 * element's authored scope. The provider packs one enclosing footprint.
 * When the elements are in separate branches, use their sibling units
 * at the nearest shared scope. Conflicting scope hints keep the first
 * valid side hint without creating a containment cycle.
 * UML 2.5.1 §7.2.3.2 and PlantUML Class, “Notes and stereotypes”.
 * https://www.omg.org/spec/UML/2.5.1/PDF
 * https://plantuml.com/class-diagram */
export function groupGraphNoteUnits(
  root: ElkNode, diagram: GraphDiagram, ids: ReadonlyMap<string, string>, anchors?: ReadonlyMap<string, string>,
): ReadonlyMap<string, readonly Unit[]> {
  const grouped = new Map<string, readonly Unit[]>();
  const candidates = diagram.nodes.filter(node => node.attachment);
  if (!candidates.length) return grouped;
  const owners = new Map<string, string>();
  const scopes = [root];
  for (let cursor = 0; cursor < scopes.length; cursor++) {
    const scope = scopes[cursor]!;
    for (const child of scope.children ?? []) {
      owners.set(child.id, scope.id);
      scopes.push(child);
    }
  }
  const path = (id: string) => {
    const ancestors = [id];
    for (let owner = owners.get(id); owner; owner = owners.get(owner)) ancestors.push(owner);
    return ancestors.reverse();
  };
  const placements = new Map<string, Map<string, Unit>>();
  for (const node of candidates) {
    const attachment = node.attachment!;
    const noteId = ids.get(node.id);
    const targetId = 'of' in attachment ? ids.get(attachment.of.split('.', 1)[0]!) : anchors?.get(attachment.edge);
    if (!noteId || !targetId || noteId === targetId) continue;
    const note = path(noteId), target = path(targetId);
    let split = 1;
    while (note[split] !== undefined && note[split] === target[split]) split++;
    const id = note[split], receiver = target[split];
    if (!id || !receiver) continue;
    const scope = note[split - 1]!;
    const links = placements.get(scope) ?? new Map<string, Unit>();
    if (links.has(id)) continue;
    let ancestor: string | undefined = receiver;
    while (ancestor && ancestor !== id) ancestor = links.get(ancestor)?.target;
    if (ancestor === id) continue;
    links.set(id, { id, target: receiver, side: attachment.position });
    placements.set(scope, links);
  }

  for (const scope of scopes.reverse()) {
    const units = placements.get(scope.id);
    if (!units?.size) continue;
    const siblings = scope.children ?? [];
    const byId = new Map(siblings.map(node => [node.id, node]));
    const attached = new Map<string, Unit[]>();
    for (const unit of units.values()) {
      const list = attached.get(unit.target) ?? [];
      list.push(unit);
      attached.set(unit.target, list);
    }
    const combine = (item: ElkNode): ElkNode => {
      const notes = attached.get(item.id);
      if (!notes?.length) return item;
      const id = 'note-unit:' + item.id;
      const children = [item, ...notes.map(note => combine(byId.get(note.id)!))];
      grouped.set(id, notes);
      return { id, children };
    };
    scope.children = siblings.filter(child => !units.has(child.id)).map(combine);
  }
  return grouped;
}

type Sized = ElkNode & { width: number; height: number };
type SideBoxes = Record<NoteSide, Sized[]>;
const maximum = (boxes: Sized[], axis: 'width' | 'height') => Math.max(0, ...boxes.map(box => box[axis]));
const total = (boxes: Sized[], axis: 'width' | 'height') =>
  boxes.reduce((sum, box) => sum + box[axis], 0) + Math.max(0, boxes.length - 1) * noteGap;

export function packGraphNoteUnit(scope: ElkNode, groups: ReadonlyMap<string, readonly Unit[]>): ElkNode | undefined {
  const placements = groups.get(scope.id);
  if (!placements) return;
  const [target, ...notes] = scope.children as [Sized, ...Sized[]];
  const sides: SideBoxes = { left: [], right: [], top: [], bottom: [] };
  for (const [index, note] of notes.entries()) sides[placements[index]!.side].push(note);

  const left = maximum(sides.left, 'width'), right = maximum(sides.right, 'width');
  const top = maximum(sides.top, 'height'), bottom = maximum(sides.bottom, 'height');
  const leftSpace = left && left + sideGap, rightSpace = right && right + sideGap;
  const topSpace = top && top + sideGap;
  const middleWidth = leftSpace + target.width + rightSpace;
  const middleHeight = Math.max(target.height, total(sides.left, 'height'), total(sides.right, 'height'));
  const width = Math.max(middleWidth, total(sides.top, 'width'), total(sides.bottom, 'width'));
  const middleX = (width - middleWidth) / 2;
  const height = topSpace + middleHeight + (bottom && bottom + sideGap);
  const placedTarget = { ...target, x: middleX + leftSpace, y: topSpace + (middleHeight - target.height) / 2 };

  const placed = [placedTarget];
  for (const side of ['left', 'right'] as const) {
    let y = topSpace + (middleHeight - total(sides[side], 'height')) / 2;
    for (const box of sides[side]) {
      const x = side === 'left' ? middleX + left - box.width : placedTarget.x + target.width + sideGap;
      placed.push({ ...box, x, y });
      y += box.height + noteGap;
    }
  }
  for (const side of ['top', 'bottom'] as const) {
    let x = (width - total(sides[side], 'width')) / 2;
    for (const box of sides[side]) {
      const y = side === 'top' ? top - box.height : topSpace + middleHeight + sideGap;
      placed.push({ ...box, x, y });
      x += box.width + noteGap;
    }
  }
  return { ...scope, width, height, children: placed, edges: routeMeasuredEdges(scope.edges ?? [], placed) };
}

/** A measured note unit reaches the provider as one footprint. In the
 * ELK scope API, including its children would run another layout pass
 * inside the unit and overwrite the side positions calculated here.
 * Apply the provider's outer position to each intact measured subtree.
 * https://eclipse.dev/elk/reference/options/org-eclipse-elk-hierarchyHandling.html */
export async function packGraphNoteScope(
  scope: ElkNode, groups: ReadonlyMap<string, readonly Unit[]>, layout: (scope: ElkNode) => Promise<ElkNode>,
): Promise<ElkNode> {
  const group = packGraphNoteUnit(scope, groups);
  if (group) return group;
  const byId = new Map(scope.children?.map(child => [child.id, child]));
  const packed = await layout({ ...scope, children: scope.children?.map(({ children, edges, ...box }) => box) });
  return { ...packed, children: packed.children?.map(child => {
    const measured = byId.get(child.id)!;
    return { ...child, children: measured.children, edges: measured.edges };
  }) };
}
