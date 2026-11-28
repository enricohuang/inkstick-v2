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

Compact source sets the same spacing with `Margin` in a `document`
stylesheet block. Use one to four whole logical pixel distances. Two
values set vertical and horizontal spacing. Three set top, horizontal,
and bottom. Four set top, right, bottom, and left. Use the top-level
`document` scope or `root { document { ... } }`. Diagram-qualified
`Margin` reports a warning. Compact Activity and Flowchart sources use
half the authored distance on each side. Each property follows source
order independently. An unsupported value spelling inserts a zero margin and
reports a warning. Distances greater than 2147483647 report an error.
[PlantUML styles](https://plantuml.com/style-evolution),
[CSS 2.1 §8.3](https://www.w3.org/TR/CSS2/box.html#margin-properties)

The [compact example](../examples/page-margins.ink) puts all four
distances around a Class diagram.

```sh
npm run examples -- page-margins-style
```
