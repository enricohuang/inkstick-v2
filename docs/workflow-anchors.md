# Empty workflow positions

Activity, Interaction Overview, and Flowchart support invisible positions
in canonical JSON. Use an anchor to align parts of a workflow or leave
space for a continuation. Its stable `id` is separate from node IDs.
`after` lists preceding vertices or anchors. `before` identifies a real
continuation vertex. Both are optional. Set `parent` for an owned
position, including every position in a swimlane view.

```js
import { diagram, layoutGraph } from '@inkstick/core';

const checks = diagram('activity')
  .action('verify', 'Verify checks')
  .action('record', 'Record sign-off')
  .flowAnchor('handoff', { after: ['verify'], before: 'record' });

const { flowAnchors } = await layoutGraph(checks.build());
console.log(flowAnchors);
```

The builder inherits ownership inside `within(parent)`. Anchors must
refer to existing elements, and anchor ordering must be acyclic. The
layout returns each position in `flowAnchors` with its measured center.
Ordering reserves space without producing a visible line or adding a
UML vertex or edge. Authored workflow edges describe the actual behavior.

Run `npm run examples -- workflow-flow-anchors` to render a
[two-lane handoff](../examples/workflow-flow-anchors.json) with both drawing styles.

When an anchor sits between the two ends of an existing control or object
flow, the drawing routes that flow through the position. An authored
caption or guard appears at the first segment. Source and receiver glyphs
stay at the real ends, and consecutive positions share a continuation
without repeating its arrowheads. SVG marks these shafts with
`data-flow-view="flow-anchor"` and identifies the source segment's
authored relationship with `data-semantic-edge`.

Run `npm run examples -- typed-workflow-anchor-shafts` to render a
[typed ObjectFlow through consecutive empty positions](../examples/typed-workflow-anchor-shafts.json).

## Jumps and real flows

Use `flowJumps` or `.flowJump(from, to, options)` to draw a transfer.
The source can be a real vertex or an anchor. The destination is always
an anchor. An optional `edge` names an existing ControlFlow or
ObjectFlow. That flow must connect a real source of the jump to the
destination anchor's `before` vertex. A real flow can bind one jump.

A transfer without `edge` adds view ink without creating a UML edge.
Use an anchor without `before` for a dangling transfer. Optional
`label`, `guard`, `guardDisplay`, and `style` select how the jump is
drawn. A shared landing can receive both ordinary and jump shafts while
preserving each authored relationship. The derived SVG group carries
`data-flow-view="flow-jump"`.

Run `npm run examples -- workflow-jump-bindings` for a
[bound ObjectFlow return and an unbound escalation](../examples/workflow-jump-bindings.json).

A relationship Comment can use the real flow ID as its attachment.
The tether follows the measured shaft through an ordinary anchor or a
jump. Run `npm run examples -- workflow-shaft-note` for a
[Comment on an ObjectFlow routed through two empty positions](../examples/workflow-shaft-note.json).

## Compact Activity and Flowchart

Write `label NAME` to record a position and `goto NAME` to draw a
transfer. Names are unquoted and case sensitive. A backward jump uses
the most recent previous declaration, and a forward jump uses the first
following declaration. Repeated declarations have separate identities.
An unknown name receives a warning and its own empty target. An unused
label at the end receives a warning and is omitted.

A label in an otherwise empty conditional arm binds to that arm's merge.
A jump can use a caption from a preceding arrow annotation. The compiler
retains source positions for both the commands and the caption.

Run `npm run examples -- source-workflow-jumps` for a
[shipment review loop and forward transfer](../examples/source-workflow-jumps.ink).

[OMG UML 2.5.1 §§15.2.3.2–15.2.3.3](https://www.omg.org/spec/UML/2.5.1/PDF) ·
[PlantUML Activity, Goto and Label Processing](https://plantuml.com/activity-diagram-beta#goto-and-label-processing-label-goto)
