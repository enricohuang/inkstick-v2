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
