# Local workflow containers

Use a `group` or local `swimlane` node to organize related actions.
Set each child's `parent` to its enclosing node and connect the actions
with their usual flows. The container can use `group`, `partition`,
`package`, `rectangle` or `card` for its boundary shape.

```js
import { diagram } from '@inkstick/core'

const review = diagram('activity')
  .group('intake', 'Intake review', inside => {
    inside.node('action', 'register', 'Register the record')
    inside.node('action', 'verify', 'Compare the signature')
    inside.connect('register', 'verify')
  }, { containerShape: 'group' })
  .group('reserved', 'Reserved review', () => {}, {
    container: true, containerShape: 'card'
  })
  .build()
```

Set `container: true` to reserve an empty interior. For ordered
full-width swimlanes, use the diagram's `swimlanes` array.

Run `npm run examples -- workflow-local-containers` for the
[complete JSON example](../examples/workflow-local-containers.json).

## Compact source

Write `group`, `partition`, `package`, `rectangle` or `card` before
the title. Close the scope with a standalone `}` or `end group`.
Use a complete quoted title to preserve spaces, and put an optional
`#color` before or after it.

```plantuml
start
group #lightblue "Intake review" {
  :Register the record;
  partition "Verification" {
    :Compare the seal;
  }
}
stop
```

Run `npm run examples -- source-local-workflow-containers` for
[braced, nested and empty compact scopes](../examples/source-local-workflow-containers.ink).

[OMG UML 2.5.1 §§15.6.3.1 and 15.6.4.1 Activity Partitions](https://www.omg.org/spec/UML/2.5.1/PDF)
· [PlantUML Activity grouping](https://plantuml.com/activity-diagram-beta#772273da3919bcd1)
