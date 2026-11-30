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

Render the [JSON example](../examples/workflow-conditional-chain.json)
with both backends using `npm run examples -- workflow-conditional-chain`.

[OMG UML 2.5.1 §15.3.3.6 Decision Nodes](https://www.omg.org/spec/UML/2.5.1/PDF)
· [PlantUML Activity horizontal tests](https://plantuml.com/activity-diagram-beta#several-tests-horizontal-mode)
· [PlantUML Activity vertical tests](https://plantuml.com/activity-diagram-beta#several-tests-vertical-mode)
