# Workflow conditional chains

List existing decision IDs in fallback order in `conditionalChains`
for Activity, flowchart, and interaction overview models. Connect each
adjacent pair with a ControlFlow and author the guards on their flows.

```js
import { diagram } from '@inkstick/core'

const review = diagram('activity')
  .node('decision', 'urgent', 'Urgent?')
  .node('decision', 'known', 'Known issue?')
  .node('action', 'notify', 'Notify the response team')
  .node('action', 'resolve', 'Apply the documented fix')
  .connect('urgent', 'notify', 'control-flow', { guard: 'yes' })
  .connect('urgent', 'known', 'control-flow', { guard: 'no' })
  .connect('known', 'resolve', 'control-flow', { guard: 'yes' })
  .conditionalChain(['urgent', 'known'])
  .build()
```

Predicates default to a horizontal row. Set
`layoutOptions.conditionalLayout` to `"vertical"` for a column, or set
`layout` on a particular chain. The builder accepts that override as
its second argument. Visual containment and explicit flow placement
take precedence and yield located warnings when they conflict.

In a vertical chain, an entry owned by one predicate sits to its right.
Shared entries and merge nodes use their ordinary placement. The
predicate column stays aligned when branches have different widths.
Run `npm run examples -- workflow-vertical-conditional-arms` for the
[vertical example](../examples/workflow-vertical-conditional-arms.json).

In a swimlane view, eligible predicates or branch entries share a
rank, with every node inside its authored lane. A lane reserves space
for aligned predicates and their measured neighbors.
Run `npm run examples -- workflow-conditional-swimlanes` for the
[swimlane example](../examples/workflow-conditional-swimlanes.json).

## Compact source

Use `elseif (condition) then (label)` to add an alternative test.
A parenthesized label before `elseif` captions the previous
predicate's fallback. An optional final `else (label)` supplies the
last fallback path. `is (label) then` and `equals (label) then`
are alternative ways to write the passing caption.

```plantuml
start
if (Intake packet is complete?) then (yes)
  :Record the shipment;
(needs a seal) elseif (Archive has a signed copy?) then (yes)
  :Attach the signed copy;
else (manual review)
  :Send to the intake desk;
endif
stop
```

Run `npm run examples -- source-workflow-conditional-chains` for the
[runnable compact example](../examples/source-workflow-conditional-chains.ink).

Set `!pragma useVerticalIf on` or `true` for vertical predicate chains.
`off` and `false` select horizontal layout. The last value applies to
the whole Activity or flowchart, including chains written earlier.
Other values use the horizontal fallback with a source warning.

Run `npm run examples -- source-workflow-vertical-chains` for the
[vertical compact example](../examples/source-workflow-vertical-chains.ink).

## Switch branches

Use `switch (condition)`, one or more `case (guard)` arms, and
`endswitch`. Each case is a guarded ControlFlow from the same decision.
Continuing case arms meet at a single merge. A case ending in a final
node retains its own termination.

Run `npm run examples -- source-workflow-switch` for the
[inspection switch example](../examples/source-workflow-switch.ink).
[PlantUML Activity switch and case](https://plantuml.com/activity-diagram-beta#switch-and-case-switch-case-endswitch)

Render the [JSON example](../examples/workflow-conditional-chain.json)
with both backends using `npm run examples -- workflow-conditional-chain`.

[OMG UML 2.5.1 §15.3.3.6 Decision Nodes](https://www.omg.org/spec/UML/2.5.1/PDF)
· [PlantUML Activity horizontal tests](https://plantuml.com/activity-diagram-beta#several-tests-horizontal-mode)
· [PlantUML Activity vertical tests](https://plantuml.com/activity-diagram-beta#several-tests-vertical-mode)
