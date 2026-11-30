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

[OMG UML 2.5.1 §§15.2.3.2–15.2.3.3](https://www.omg.org/spec/UML/2.5.1/PDF) ·
[PlantUML Activity, Goto and Label Processing](https://plantuml.com/activity-diagram-beta#goto-and-label-processing-label-goto)
