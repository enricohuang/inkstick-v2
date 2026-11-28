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
