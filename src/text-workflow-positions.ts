import { withSourceContext, type Diagnostic, type SourceLocation } from './diagnostics.js';
import type { FlowAnchor, FlowJump, GraphInput } from './model.js';
import type { ActivityArrowPaint } from './text-activity-arrow-paint.js';
import type { SourceMap } from './text-source.js';
import type { InlineDisplay } from './text-display.js';

export interface WorkflowTail {
  id: string;
  guard?: string;
  guardDisplay?: 'plain' | 'hidden';
  guardSource?: InlineDisplay;
  location?: SourceLocation;
  positions?: string[];
  arrow?: WorkflowArrow;
}

export interface WorkflowArrow {
  label?: string;
  paint?: ActivityArrowPaint;
  location: SourceLocation;
}

type WorkflowEdge = NonNullable<GraphInput['edges']>[number];
type WorkflowPosition = { name: string; anchor: FlowAnchor; location: SourceLocation };
type PendingJump = {
  name: string;
  declaration?: WorkflowPosition;
  parent?: string;
  tails: WorkflowTail[];
  arrow?: WorkflowArrow;
  location: SourceLocation;
};

export function workflowPositionHead(value: string): { command: 'label' | 'goto'; name?: string; length: number } | undefined {
  const word = value.split(/\s/, 1)[0]!;
  const command = word.toLowerCase();
  if (command !== 'label' && command !== 'goto') return undefined;
  const name = value.slice(word.length).trim();
  const letters = Array.from(name);
  const valid = letters.length > 0 && /[\p{L}\p{N}_]/u.test(letters[0]!) &&
    letters.slice(1).every(character => /[\p{L}\p{N}_.-]/u.test(character));
  return { command, ...(valid && { name }), length: word.length };
}

/**
 * PlantUML Activity, “Goto and Label Processing”, supplies the compact
 * keywords and uses labels as alignment positions. Bind a backward jump
 * when it is read, so a later redeclaration cannot retarget it. Resolve
 * forward jumps after the diagram's continuation vertices are known.
 * https://plantuml.com/activity-diagram-beta#goto-and-label-processing-label-goto
 */
export class WorkflowPositions {
  private readonly latest = new Map<string, WorkflowPosition>();
  private readonly first = new Map<string, WorkflowPosition>();
  private readonly positions = new Map<string, WorkflowPosition>();
  private readonly transfers: PendingJump[] = [];
  private pending: string[] = [];

  constructor(
    private readonly lines: readonly string[], private readonly sourceMap: SourceMap, private readonly diagnostics: Diagnostic[],
  ) {}

  private warning(code: string, message: string, location: SourceLocation, hint?: string): void {
    this.diagnostics.push(withSourceContext({ severity: 'warning', code, path: '$', message, hint, location }, this.lines));
  }

  private position(name: string, after: readonly string[], location: SourceLocation, parent?: string): WorkflowPosition {
    const id = '_text_anchor_' + (this.positions.size + 1);
    const anchor = { id, ...(parent && { parent }), ...(after.length && { after: [...new Set(after)] }) };
    const position = { name, anchor, location };
    this.positions.set(id, position);
    return position;
  }

  label(name: string, tails: WorkflowTail[], lastNode: string | undefined, location: SourceLocation, parent?: string): WorkflowTail[] {
    if (this.latest.has(name)) this.warning('text-label-redefined',
      `Label "${name}" is redeclared; subsequent jumps use this position.`, location,
      'Use distinct, case-sensitive names when jumps should reach different positions.');
    const previous = this.pending.at(-1) ?? lastNode;
    const after = tails.length ? tails.map(tail => tail.positions?.at(-1) ?? tail.id) : previous ? [previous] : [];
    const definition = this.position(name, after, location, parent);
    if (!this.first.has(name)) this.first.set(name, definition);
    this.latest.set(name, definition);
    this.pending.push(definition.anchor.id);
    return tails.map(tail => ({ ...tail, positions: [...tail.positions ?? [], definition.anchor.id] }));
  }

  jump(name: string, tails: WorkflowTail[], arrow: WorkflowArrow | undefined, location: SourceLocation, parent?: string): void {
    this.transfers.push({ name, tails, arrow, location, parent, declaration: this.latest.get(name) });
  }

  nextBranch(): void {
    this.pending = [];
  }

  continueAt(id: string, tails: readonly WorkflowTail[]): void {
    // The preceding arm may be parked while its sibling is compiled.
    // Bind that arm's positions when the merge consumes its own tails.
    for (const position of this.pending) this.positions.get(position)!.anchor.before = id;
    this.pending = [];
    this.bindTails(id, tails);
  }

  bindTails(id: string, tails: readonly WorkflowTail[]): void {
    const bound = new Set(tails.flatMap(tail => tail.positions ?? []));
    for (const position of bound) this.positions.get(position)!.anchor.before = id;
    if (bound.size) this.pending = this.pending.filter(position => !bound.has(position));
  }

  /** An explicit return action owns its pending labels. The ordinary
   * body tail stays separate and does not rebind them at loop closure. */
  bindReturn(target: string, tails: WorkflowTail[]): WorkflowTail[] {
    if (!this.pending.length) return tails;
    const declarations = new Set(this.pending);
    for (const id of declarations) {
      const anchor = this.positions.get(id)!.anchor;
      anchor.before = target;
      delete anchor.after;
    }
    this.pending = [];
    return tails.map(tail => ({ ...tail, positions: tail.positions?.filter(id => !declarations.has(id)) }));
  }

  finish(emit: (tail: WorkflowTail, target: string, location: SourceLocation, arrow?: WorkflowArrow) => WorkflowEdge):
    Pick<GraphInput, 'flowAnchors' | 'flowJumps'> {
    const used = new Set<string>();
    const jumps: FlowJump[] = [];
    for (const transfer of this.transfers) {
      let declared = transfer.declaration ?? this.first.get(transfer.name);
      const { name, location } = transfer;
      if (!declared) {
        this.warning('text-goto-unresolved', `Label "${name}" is undeclared; the jump ends at an empty view position.`, location,
          'Declare the case-sensitive label at the destination to connect real workflow vertices.');
        if (!transfer.tails.length) continue;
        declared = this.position(name, transfer.tails.map(tail => tail.positions?.at(-1) ?? tail.id), location, transfer.parent);
      }
      const { anchor } = declared;
      used.add(anchor.id);
      for (const tail of transfer.tails) {
        for (const id of tail.positions ?? []) used.add(id);
        const arrow = transfer.arrow ?? tail.arrow;
        const edge = anchor.before ? emit(tail, anchor.before, location, arrow) : undefined;
        if (edge) edge.id = '_text_jump_' + (jumps.length + 1);
        const jump: FlowJump = {
          from: tail.positions?.at(-1) ?? tail.id,
          to: anchor.id,
          ...(edge && { edge: edge.id }),
          ...(arrow?.label !== undefined && { label: arrow.label }),
          ...(tail.guard !== undefined && { guard: tail.guard, guardDisplay: tail.guardDisplay }),
          ...(arrow?.paint && { style: arrow.paint.style }),
        };
        const path = 'flowJumps.' + jumps.length;
        this.sourceMap[path] = location;
        this.sourceMap[path + '.to'] = location;
        if (jump.label !== undefined) this.sourceMap[path + '.label'] = arrow!.location;
        if (jump.guard !== undefined) this.sourceMap[path + '.guard'] = tail.location ?? location;
        if (jump.style) {
          this.sourceMap[path + '.style'] = arrow!.location;
          for (const [field, origin] of Object.entries(arrow!.paint!.origins))
            this.sourceMap[path + '.style.' + field] = origin;
        }
        jumps.push(jump);
      }
    }
    if (this.transfers.length) for (const { anchor } of this.positions.values()) {
      if (anchor.before) used.add(anchor.id);
    }
    for (const id of used) {
      for (const predecessor of this.positions.get(id)?.anchor.after ?? []) {
        if (this.positions.has(predecessor)) used.add(predecessor);
      }
    }
    const anchors: FlowAnchor[] = [];
    for (const { name, anchor, location } of this.positions.values()) {
      if (used.has(anchor.id)) {
        const path = 'flowAnchors.' + anchors.length;
        this.sourceMap[path] = location;
        this.sourceMap[path + '.id'] = location;
        if (anchor.parent) this.sourceMap[path + '.parent'] = location;
        if (anchor.before) this.sourceMap[path + '.before'] = location;
        anchor.after?.forEach((_, index) => { this.sourceMap[`${path}.after.${index}`] = location; });
        anchors.push(anchor);
      } else if (!anchor.before) {
        this.warning('text-label-noop', `Unreferenced label "${name}" has no following activity node and is omitted.`, location);
      }
    }
    return { ...(anchors.length && { flowAnchors: anchors }), ...(jumps.length && { flowJumps: jumps }) };
  }
}
