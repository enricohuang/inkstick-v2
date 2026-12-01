# Presentation boundary anchors

A deployment drawing can show where a route touches a visual container.
Set `notation` to `"boundary"` on the owner's port and refer to it as
`owner.port`. Use `view-connection` for a visual route or `annotation`
for a note. Set `side` to choose a border when the position matters.

The [inspection handoff](../examples/canonical-boundary-ports.json)
draws a route from an intake desk to a labeled anchor on a rectangular
review area. Generate both renderer previews with:

```sh
npm run examples -- canonical-boundary-ports
```

The [specimen intake example](../examples/boundary-anchor-faces.json)
connects a cart and a contained shelf to opposite faces of the same
anchor. The square sits against the stack's inset side. An external
route meets the square's outer face. A route to a descendant meets
the inner face, including when the descendant is nested in another
container. The same rule applies when the authored arrow is reversed.
An internal relationship caption reserves room inside the owner, even
when the Package frame is hidden with `style.packageFrame: false`.

```sh
npm run examples -- boundary-anchor-faces
```

A builder supplies the same fields as JSON. The anchor works in both
UML 1.x and UML 2.x views that support visual connections.

```js
import { diagram, render } from '@inkstick/core';

const inspection = diagram('deployment', { umlVersion: '1.4' })
  .component('Desk', 'Intake desk')
  .description('rectangle', 'Review', 'Review area', {
    ports: [{ id: 'inbox', notation: 'boundary', side: 'west' }],
  })
  .viewConnect('Desk', 'Review.inbox', { navigation: 'target' })
  .build();

const result = await render(inspection);
```

An ordinary UML Port is a Property of an EncapsulatedClassifier and
uses the version and owner checks for that semantic construct. A
boundary anchor carries display and routing information. Drawing XMI
with metadata preserves that information in the canonical model
annotation. Use the carrier appropriate to the diagram's UML version,
such as `argo` for a UML 1.4 deployment drawing.

[OMG UML 2.5.1 §11.3.3.1 and §11.3.4](https://www.omg.org/spec/UML/2.5.1/PDF) ·
[PlantUML deployment ports](https://plantuml.com/deployment-diagram#76402ab93d6541bf)
