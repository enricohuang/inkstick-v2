# Document captions and legends

Use `caption` for a figure label below the diagram. A `legend` has its
own measured outline and can sit above or below the drawing. Both
fields accept text, block alignment and optional text alignment.
Legend text is left-aligned inside the outline by default. Legends
otherwise default to bottom placement and a centered outline.

```json
{
  "caption": { "text": "Figure 1. The inventory handoff.", "alignment": "left" },
  "legend": {
    "text": "Solid lines show requests.\nDashed lines show replies.",
    "position": "top",
    "alignment": "right"
  }
}
```

Both rendering styles measure the text with their bundled fonts.
The page positions of the drawing and its annotations are available
through `render().document`. The family layout retains body-local
coordinates. Selected Sequence views expand `%page%` and
`%lastpage%` in their annotations. A whole drawing retains the
authored strings.

Render the [two-party example](../examples/document-captions.json).

```sh
npm run build
npm run examples -- document-captions
```

Use `caption TEXT` and `legend TEXT` in compact source. A caption with
no inline text opens a block closed by `end caption`. A legend opens a
block when it is bare or followed by an exact placement such as
`legend top right`. Close it with `end legend`. An explicit colon
introduces literal text, so `legend: TOP RIGHT` displays those words.
Inline text accepts `\n`. Wrap a literal inline legend in double quotes
when it matches a placement keyword. [PlantUML common commands](https://plantuml.com/commons)

```sh
npm run examples -- document-captions-source
```

Compact `title`, `header`, and `footer` also accept inline text or
multiline blocks. Close each block with `end title`, `end header`, or
`end footer`. Headers default to right alignment and footers default
to center. An alignment goes before the header or footer keyword, as
in `left header Incoming stock`. A later declaration replaces the
entire field, including its alignment. The
[document example](../examples/document-annotations.ink) uses all five
text fields around a Class drawing.

Titles use a 28 logical-pixel default in both drawing styles. A color-only
or face-only title rule retains that size. Set `titleStyle.text.size` in
JSON or use `TitleFontSize` in compact source to choose a different size.

```sh
npm run examples -- document-annotations
```

Text fields can also make a [cover sheet](../examples/document-cover.ink)
with no drawing. Its dimensions come from the measured annotations,
and `render().document.body` then has width and height zero. Structural
source pages and independent envelopes can combine these sheets with
ordinary drawings.

```sh
npm run examples -- document-cover
```

[Document frame paints](document-frame-paints.md) set fills and strokes
independently of the annotation text.

## Legacy source notices

Direct `skinparam Padding` and `skinparam ParticipantPadding` declarations
produce migration notices in a plain-text block. The block lists each
message once in source order. The latest global `Padding` value sets a
scalar text inset on the supported caption roles. The same field inside
an unnamed `skinparam` block sets the inset without adding a notice.
`ParticipantPadding` reports a warning and leaves participant geometry
unchanged. Use a role's CSS `Padding` to set its box inset.
[PlantUML Skinparam](https://plantuml.com/skinparam) · [PlantUML Style Evolution](https://plantuml.com/style-evolution)

```sh
npm run examples -- legacy-padding-notices
```

[Pickup window example](../examples/legacy-padding-notices.ink)

The optional `notices` array accepts up to 64 ordered text boxes.
They appear after the heading and before the drawing. Each notice can
choose plain or Creole text, horizontal alignment, and a frame. Select their
shared defaults with `notice` and `notice-frame`, or one notice with
an ID such as `notice-0` for the first entry. Selected Sequence pages
expand `%page%` and `%lastpage%` in notices.

```sh
npm run examples -- document-notices
```

[Notice example](../examples/document-notices.json)

A compact title can include a link such as
`title [[https://example.org/dispatch Open the dispatch checklist]]`.
The title uses the same measured caption box with the default underline
and with an explicit link width or color. Try
`npm run examples -- linked-document-title`.
[Dispatch checklist](../examples/linked-document-title.ink) · [PlantUML titles](https://plantuml.com/commons) · [PlantUML links](https://plantuml.com/link)
