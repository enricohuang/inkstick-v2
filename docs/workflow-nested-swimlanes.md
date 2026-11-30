# Nested workflow containers in arranged lanes

List the ordered lanes in `swimlanes`. Each listed ID identifies a root
`swimlane` node. Give nested groups, local partitions and their actions a
`parent` under one listed lane. The lane layout places each top-level cell
with the space needed by its descendants, including captions and local routes.

Connect real child actions by ID, even when they live under a local boundary.
The following example sends the verified seal from a nested inspection group
to the Records lane and keeps its outgoing ControlFlow on the action.

Run `npm run examples -- workflow-nested-swimlanes` for the
[complete arranged example](../examples/workflow-nested-swimlanes.json).
Set `direction` to `right` for horizontal lanes.

[OMG UML 2.5.1 §§15.6.3.1 and 15.6.4.1 ActivityPartition and nested lane notation](https://www.omg.org/spec/UML/2.5.1/PDF)
