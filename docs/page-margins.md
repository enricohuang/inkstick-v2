# Page margins

Set `pageStyle.margin` to one logical pixel distance or an object with
`top`, `right`, `bottom`, and `left`. Distances are nonnegative.
The margin surrounds the measured document, including its header, title,
diagram and footer.

```json
{
  "pageStyle": {
    "margin": { "top": 18, "right": 32, "bottom": 24, "left": 46 }
  }
}
```

Build and render the [Class example](../examples/page-margins.json).

```sh
npm run build
npm run examples -- page-margins
```

A page style rule can supply a margin for all diagrams or a named diagram
family. Explicit `pageStyle.margin` overrides that rule. The diagram body
and captions move together, preserving their measured distances and
relationship routing. Inkstick adds the logical margin, applies export
scale and DPI, then adds any physical margin around each selected tile.
[Export sizing guide](export-sizing.md)
