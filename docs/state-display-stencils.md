# State display stencils

Set `stateNotation` on a leaf State to choose a pin rectangle,
four-cell expansion strip or the SDL receive outline. The State keeps
its identity and the same incoming and outgoing transitions. The
`stateSymbols` and `stateSymbolDefinitions` exports describe the
available glyphs and their placement roles.

```js
import { diagram, renderSvg } from '@inkstick/core';

const app = diagram('state')
  .state('Processing')
  .stateSymbol('input-pin', 'Request', 'Ready request', { parent: 'Processing' })
  .stateSymbol('sdl-receive', 'Confirm', 'Confirm delivery', { parent: 'Processing' })
  .connect('Request', 'Confirm', 'transition');

await renderSvg(app);
```

A pin or expansion strip needs a containing State or Region.
`stateBoundaryOwners` also recognizes an enclosing State frame.
An SDL receive stencil can stand alone. A symbol can retain
authored behavior rows for interchange. Use a State box to display
those rows. Entry and exit point symbols use their own UML kinds.

Run `npm run examples -- state-display-stencils` for the
[delivery State view](../examples/state-display-stencils.json).
[PlantUML State Diagram](https://plantuml.com/state-diagram) ·
[OMG UML 2.5.1 §§14.2.3, 16.14.23 and 16.14.33](https://www.omg.org/spec/UML/2.5.1/PDF)

## Place symbols on the owner boundary

Entry points, input pins and expansion inputs straddle the west
boundary. Exit points, output pins and expansion outputs use the east
boundary. The containing State, nearest Region, or presentation
frame supplies the line. Boundary captions reserve space inside that
owner. A transition uses the glyph reception from inside or outside
according to its other endpoint. The canonical parent and transition
identity remain available to readers.

Run `npm run examples -- state-boundary-receptions` for the
[dispatch Regions](../examples/state-boundary-receptions.json).
[OMG UML 2.5.1 §14.2.4.6](https://www.omg.org/spec/UML/2.5.1/PDF)

## Name compact State vertices

In compact State source, the first stereotype group can select
`<<start>>`, `<<end>>`, `<<choice>>`, `<<fork>>`, `<<join>>`,
`<<history>>` or `<<history*>>`. Continue to use the same name or alias on
every transition. A later declaration can select a different kind.
Additional groups remain available as canonical stereotype labels.

Run `npm run examples -- source-named-state-markers` for the
[pickup decision](../examples/source-named-state-markers.ink).
[PlantUML State, stereotype examples](https://plantuml.com/state-diagram) ·
[OMG UML 2.5.1 §§14.2.4.5–6](https://www.omg.org/spec/UML/2.5.1/PDF)

## Write compact pin and boundary symbols

Put a single marker on a leaf declaration. Use `<<entryPoint>>` or
`<<exitPoint>>` for connection point pseudostates, `<<inputPin>>` or
`<<outputPin>>` for pins, and `<<expansionInput>>` or `<<expansionOutput>>`
for strips. Declare these inside a State, Region or State frame. A leaf
with `<<sdlreceive>>` can stand on its own. Use its alias on transitions
inside and outside the owner.

Several stereotype groups retain their ordinary meanings. A State with
children retains its composite outline, and the compiler reports a
located warning if a marker requests a leaf outline.

Run `npm run examples -- source-state-display-stencils` for the
[compact dispatch example](../examples/source-state-display-stencils.ink).
[PlantUML State, Point, Pin, Expansion and Conditional](https://plantuml.com/state-diagram) ·
[OMG UML 2.5.1 §§14.2.3.4.1 and 14.2.4.6](https://www.omg.org/spec/UML/2.5.1/PDF)

## Color compact State symbols

Write `#aliceblue` for a solid fill or `#pink-blue` for a
two-stop gradient. An ordinary State also accepts a compact border,
such as `##[dashed]navy`. With named properties, use
`#back:aliceblue;line:navy;text:purple`.

Boundary stencils use their standard outlines and accept the inline
background. The compiler gives a located warning for an ignored
boundary border or for inline paint on an SDL receive stencil.
Set an explicit canonical `style` when a custom outline is needed.

Run `npm run examples -- source-state-stencil-paints` for
[painted intake and review](../examples/source-state-stencil-paints.ink).
[PlantUML State, inline color and style](https://plantuml.com/state-diagram) ·
[PlantUML Colors, gradients](https://plantuml.com/color)

## Paint a composite State outline

With a brace body, start the inline expression with a plain background
such as `#aliceblue;line:navy` or an outline modifier such as
`#line.dotted;line:navy`. Compact `##[dotted]navy` also sets the
outline. These forms apply to both an empty brace body and a State
that contains vertices. Inline paint on a leaf accepts the named
property forms on their own.

Run `npm run examples -- source-state-composite-paint` for the
[packing composite](../examples/source-state-composite-paint.ink).
[PlantUML State, Change state color and style](https://plantuml.com/state-diagram)
