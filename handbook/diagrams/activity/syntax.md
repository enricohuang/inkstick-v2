# Activity diagrams — Syntax

[Overview](../../activity.md) · **Syntax reference** · [Examples and use cases](./examples.md)

Use compact text for action flows and canonical JSON when you want to set their fields directly. From the root of the [built checkout](../../quickstart.md),
compile this complete input to inspect the canonical model.

<<< ../../../examples/activity-conditional.ink

```sh
node dist/cli.js compile examples/activity-conditional.ink
```

Look for the `decision`, the outgoing edges guarded by `yes` and
`no`, and the `merge` that lets either path continue.
[Render the decision](./examples.md#choose-one-path-at-a-decision).

## Write actions and alternate paths

| Task | Compact form | Meaning |
| --- | --- | --- |
| Start or finish a workflow | `start` and `stop` | Draw an initial and a final mark. |
| Add an action | `:Open the locker;` | Adds an action with that caption in source order. |
| Choose an outcome | `if (Pickup code valid?) then (yes)`, `else (no)`, `endif` | The question labels the decision. The labels on the paths distinguish the guards. |
| Split and reunite concurrent flows | `fork`, `fork again`, `end fork` | The first bar starts the branches and the second joins those that continue. |

Read [branches and loops](https://github.com/enricohuang/inkstick-v2/blob/main/docs/workflow-source-controls.md#branches-and-loops)
for longer conditional chains and explicit retries. The
[parallel checks](./examples.md#join-parallel-parcel-checks) show the
whole fork block.

## Give a lane to each team

In JSON, give each `swimlane` node a distinct ID. A node's `parent`
places it in that lane. Use `swimlanes` for lane order, and put the
action IDs on the flow edges. The
[handoff scenario](./examples.md#show-a-handoff-between-swimlanes)
shows a flow crossing from Depot to Sorting.
[Compact lanes and containers](https://github.com/enricohuang/inkstick-v2/blob/main/docs/workflow-source-controls.md#containers-and-swimlanes)

[OMG UML 2.5.1 §§15.3.3.3–15.3.3.5](https://www.omg.org/spec/UML/2.5.1/PDF) ·
[PlantUML Activity syntax](https://plantuml.com/activity-diagram-beta)
