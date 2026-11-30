# Mixed structural views

Set `mixedView: true` on canonical Class or Object input to draw together
Classifiers, instances, Components, Deployment shapes, Actors and flat
State symbols. Each element keeps its own UML kind. The selected UML
edition continues to govern admitted kinds.

```js
import { diagram, renderSvg } from '@inkstick/core';

const dispatch = diagram('class', { mixedView: true })
  .class('Parcel')
  .component('Gateway')
  .state('Ready')
  .viewConnect('Ready', 'Gateway', { navigation: 'target' });

await renderSvg(dispatch);
```

Use a `view-connection` when an arrow describes the structural drawing.
A flat State symbol in this view has no Region or substate ownership.
Use a dedicated State diagram for transitions and composite States.

Run `npm run examples -- mixed-structural-view` for the
[dispatch panel](../examples/mixed-structural-view.json).
[PlantUML Deployment, Declaring element](https://plantuml.com/deployment-diagram) ·
[OMG UML 2.5.1 §14.2](https://www.omg.org/spec/UML/2.5.1/PDF)

## Mix compact source declarations

Write `allowmixing` or `allow_mixing` in a compact structural source
document. Flat State declarations keep caption rows. Relationships
to State vertices use drawing connections, with literal labels such as
`event [parcel] / record`. Declare their composite counterparts in a
dedicated State diagram.

Run `npm run examples -- source-mixed-structural-view` for the
[compact dispatch panel](../examples/source-mixed-structural-view.ink).
[PlantUML Deployment, Declaring element](https://plantuml.com/deployment-diagram)
