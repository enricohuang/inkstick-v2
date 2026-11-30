# Parallel workflow branches

Use `fork` to start parallel branches and `fork again` to open
each additional branch from the same ForkNode. `end fork` joins
continuing branches with a JoinNode. `end merge` continues through a
MergeNode. Each branch keeps its own flow and may end independently.

```plantuml
start
fork
  :Count the loaded parcels;
fork again
  :Review the signed receipts;
end fork
:Release the shipment;
stop
```

Run `npm run examples -- source-workflow-fork` for the
[complete example](../examples/source-workflow-fork.ink).

## Specifications

Append a braced specification to a closer, such as
`end fork {both records are approved}`. JSON stores these captions in
the control node's `constraints` array. Both renderers measure the ink
beside the node and route the incident flows to the actual bar.

Run `npm run examples -- source-workflow-join-specification` for the
[join specification example](../examples/source-workflow-join-specification.ink).

## Split junctions and synchronization

Write `split`, `split again` and `end split` for thin junctions in
compact Activity source. A split arm can end independently or reach
the closing junction. Use `-[hidden]->` before a branch action to hide
that connector. A split closer has no join specification.

Run `npm run examples -- source-workflow-split` for the
[compact split example](../examples/source-workflow-split.ink).

Canonical workflow nodes support `split`, `split-merge` and
`synchronization`. Split junctions use thin lines. The synchronization
symbol uses a bar. Both styles turn the symbols across the flow axis.
When every branch arm is hidden, the split line is hidden with them.
The authored nodes and flows retain their canonical identities.

Run `npm run examples -- workflow-split-junctions` for the
[canonical split example](../examples/workflow-split-junctions.json).

[PlantUML Activity split processing](https://plantuml.com/activity-diagram-beta#39d488a91ed5c8d2)

[OMG UML 2.5.1 §§15.3.3.4 and 15.3.4.2 Join Nodes and their notation](https://www.omg.org/spec/UML/2.5.1/PDF)

[PlantUML Activity parallel processing](https://plantuml.com/activity-diagram-beta#7452578bfebedd2d)
· [OMG UML 2.5.1 §§15.3.3.3–15.3.3.5 Fork, Join and Merge Nodes](https://www.omg.org/spec/UML/2.5.1/PDF)

## Connector circles

A workflow `flow-connector` displays a label in a measured circle.
Use its ID as the endpoint of the preceding and following flows. A
longer label grows the circle. Constraint annotations remain outside.

Within compact Activity or Flowchart source, write `(A)` for a
one-character marker and `#SteelBlue:(B)` for a colored marker.
Use unique source occurrences where a flow changes route. Repeated
captions retain each occurrence and its authored connections.

Run `npm run examples -- source-workflow-connector-circles` for the
[compact connector example](../examples/source-workflow-connector-circles.ink).

Run `npm run examples -- workflow-connector-circles` for the
[connector example](../examples/workflow-connector-circles.json).

[PlantUML Activity connector](https://plantuml.com/activity-diagram-beta#f058a88644c5632e)
· [OMG UML 2.5.1 §15.2.4, Figure 15.6 ActivityEdge connector notation](https://www.omg.org/spec/UML/2.5.1/PDF)

## Ending a branch in place

Put `detach` or `kill` after an action or a completed control-flow
construct to end that branch. The final instruction stays visible and
continuing sibling branches can reach their own merge or join.
`stop` displays an ActivityFinalNode. `end` displays a FlowFinalNode.

Run `npm run examples -- source-workflow-termination` for the
[branch termination example](../examples/source-workflow-termination.ink).
[PlantUML Activity detach and kill](https://plantuml.com/activity-diagram-beta#d02f7ddcfafa91da)

### Paint on a stopped conditional arm

A simple stopped arm can apply a later arrow style to its existing
entry. Its guard and entry caption stay in place. A caption written
after termination reports an omitted arrow annotation. The unwrapped
arm of a single condition needs a continuing path to the merge for the
late style to take effect.

Run `npm run examples -- source-terminal-branch-paint` for the
[terminal paint example](../examples/source-terminal-branch-paint.ink).
[PlantUML Activity conditional termination](https://plantuml.com/activity-diagram-beta#d7b1027a512b4d7b)

## Build connector circles and synchronization bars

Use `.connector(id, caption, options)` for a connector circle.
The ID supplies its default caption. Use `.synchronization(id, options)`
for a named bar with an empty default caption. Both methods use
the same stable IDs as `.connect(from, to)` and inherit their
current `.within(parent, body)` owner.

Run `node examples/workflow-builder-controls.mjs > workflow.svg`
to render a connector and synchronization bar. The example writes
SVG to standard output.
[Workflow builder example](../examples/workflow-builder-controls.mjs) · [PlantUML Activity connector](https://plantuml.com/activity-diagram-beta#f058a88644c5632e) · [PlantUML legacy synchronization](https://plantuml.com/activity-diagram-legacy#454c65346b592d2a)
