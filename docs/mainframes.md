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

## Set the body, tab, and caption appearance

Pass `.mainframe(label, options)` to the Graph, Sequence, or Timing
builder. In JSON, put the same fields beside `mainframe.label`.
Use `style` for the mainframe's body, `headerStyle` for its tab, and
`labelTextStyle` for the caption. The caption combines the body face,
tab face, and caption overrides in that order. An independent tab
uses `headerStyle.inherit: false` to choose its own outline.

A positive body shadow follows the measured outline. The document
includes its visible bounds, and each Sequence page measures its
own fitted mainframe.

```sh
npm run examples -- document-mainframe-appearance
```

[Receiving records with a styled mainframe](../examples/document-mainframe-appearance.json)

## Target the outer frame with style rules

Use `kind: "mainframe"` on `frame`, `frame-tab`, `frame-header`, or
`frame-label` rules to select the outer appearance. An optional
`diagram` selector limits that rule to one family. A Sequence
`notation: "interaction-frame"` selector selects inner frames.
The outer caption inherits the selected heading face before its
label rule and inline caption overrides.

```sh
npm run examples -- document-mainframe-role-rules
```

[Scoped outer and inner parcel frames](../examples/document-mainframe-role-rules.json)
