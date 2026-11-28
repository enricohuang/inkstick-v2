# Diagram mainframes

Use `mainframe: { "label": "class Receiving model" }` to draw an
outer frame with a measured heading tab. Titles, headers, captions,
legends, footers, and whole-sheet borders sit outside the frame.
The family drawing keeps its own layout and relationship directions.
[PlantUML common commands](https://plantuml.com/commons)

```js
import { diagram } from '@inkstick/core';

const manifest = diagram('class', { title: 'Stock intake' })
  .class('Manifest')
  .class('Container')
  .connect('Manifest', 'Container', 'composition')
  .mainframe('class Receiving model')
  .build();
```

The frame and the drawing have separate derived bounds in the
rendered document. Add `document.body.x` and `document.body.y` to
family-local positions when placing an overlay on the page. Sequence
diagrams keep their frame in the interaction layout so logical page
views retain the same lifeline axes. The heading introduces no
model elements.

Render the [framed Class example](../examples/document-mainframe.json).

```sh
npm run build
npm run examples -- document-mainframe
```

Use `mainframe LABEL` in compact source. A structural `newpage`
starts a fresh heading. Sequence logical views share the interaction
heading. A spaced Sequence command consumes its label, including
arrow-looking text. Use `mainframe->Dock: Move` to send a message from
a lifeline named `mainframe`.

The [compact Class example](../examples/document-mainframe.ink) uses
an emphasized heading and keeps the caption outside the frame.

```sh
npm run examples -- document-mainframe-source
```
