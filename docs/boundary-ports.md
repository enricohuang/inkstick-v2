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

The [specimen release drawing](../examples/boundary-exterior-caption.json)
uses a multiline caption beside the port square. The route reaches its
outer face and bends around the measured caption when their paths meet.

```sh
npm run examples -- boundary-exterior-caption
```

The [compact intake example](../examples/compact-boundary-anchors.ink)
uses the same anchor with a description container. Put `port`, `portin`,
or `portout` inside its braces. A quoted caption can precede `as Alias`.
Use the alias on either end of a connection, or as the target of a note.
An anchor can belong to a package, artifact, action, card, cloud,
database, file, folder, frame, hexagon, process, queue, rectangle,
stack, or storage stencil. `portin` selects the west side. `port`
and `portout` select the east side.

In native source with Class, Object, or State declarations, put
`allowmixing` or `allow_mixing` before the first description container
that declares an anchor. A port-shaped row inside a Class member body
remains an ordinary member row. Explicit Inkstick diagram headers use
the selected family's canonical model rules.

The [intake review](../examples/boundary-intake-review.ink) combines
a Component and a Use Case with a visual anchor. This compact source
selects the Deployment view so all three identities remain available.

```sh
npm run examples -- boundary-intake-review
```

An explicit State view can connect a state to a visual anchor. In
that drawing connection, the bracketed words are part of the caption.

```text
diagram state
state Waiting
card Station {
  portin drop
}
Waiting --> drop : receive [signed copy]
```

```sh
npm run examples -- compact-boundary-anchors
```

The [shift handoff](../examples/qualified-boundary-anchors.ink)
uses the owner path to address the same anchor in an arrow and a note.
With `set namespaceSeparator .`, a nested station's path is
`Hub.Station.drop`. With `set namespaceSeparator ::`, quote the
whole operand as `"Hub::Station::drop"`. The JSON endpoint uses the
selected owner's canonical ID and the port ID, such as `Station.drop`.

```sh
npm run examples -- qualified-boundary-anchors
```

A quoted doubled-colon relationship operand selects its full path when
`::` is the active separator. The owner and the port alias must match.
An unmatched path can create an independent drawing endpoint under
inferred packages. An undeclared suffix below a formal port owner still
requires a matching port at model validation. With the separator inactive,
an exact declaration takes precedence and other quoted operands use the
text before the final doubled colon as their endpoint identity.

```sh
npm run examples -- description-qualified-endpoints
```

[PlantUML Deployment links and ports](https://plantuml.com/deployment-diagram) · [PlantUML Class package creation](https://plantuml.com/class-diagram)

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

## Description link captions

The first unquoted colon after a Description link target starts the
caption. `Intake --> Review::ready` connects to `Review` and displays
`:ready`, even with `set namespaceSeparator ::`. Write quoted endpoint
names when the colon belongs to the name. A colon inside a written
caption retains its text.

```sh
npm run examples -- description-colon-captions
```

[Runnable Component captions](../examples/description-colon-captions.ink) · [PlantUML Deployment, Declaring element and arrows](https://plantuml.com/deployment-diagram)
