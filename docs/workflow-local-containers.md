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

[OMG UML 2.5.1 §§15.6.3.1 and 15.6.4.1 Activity Partitions](https://www.omg.org/spec/UML/2.5.1/PDF)
· [PlantUML Activity grouping](https://plantuml.com/activity-diagram-beta#grouping)
