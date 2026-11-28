# Document frame paints

Use `titleFrameStyle` for the title box and `frameStyle` inside a
header, footer, caption, or legend. A frame can have a background,
a perimeter color or two-stop stroke gradient, a width, and a
custom dash pattern. The text keeps its own styling.

```json
{
  "title": "Inbound inspection",
  "titleFrameStyle": { "background": "aliceblue", "color": "#2d5870", "width": 3 },
  "legend": {
    "text": "Solid lines show ownership.",
    "frameStyle": { "color": "#755d2a", "line": "dashed" }
  }
}
```

Visible backgrounds and scalar perimeter colors reserve room around
the annotation. A width, dash pattern, or stroke gradient can adjust
an existing outline. Legends have an outline by default. Use width
zero to hide the outline while retaining the frame’s dimensions.
An explicit `fill: "none"` suppresses the background.

Build and render the [annotated Class example](../examples/document-frame-paints.json).

```sh
npm run build
npm run examples -- document-frame-paints
```

`fill` also accepts `hachure`, `cross-hatch`, `dots`, `zigzag`,
`dashed`, and `zigzag-line`. Pattern ink repeats from the measured
box origin, uses the diagram seed, and can sit over a literal or
gradient background. Line-based patterns also respect the frame’s dash
spacing. A zero-width outline still leaves the pattern. Try the
[pattern example](../examples/document-frame-patterns.json).
[SVG 2 §14.3, Patterns](https://www.w3.org/TR/SVG2/pservers.html#Patterns)

```sh
npm run examples -- document-frame-patterns
```

Use `titleStyle.text` or a block’s `style.text` for lettering. It
accepts a scalar color, size, bold and italic settings, a portable
font name, and text alignment within the measured box. Use `mono` or
`Courier New` for the bundled monospaced face. A size of zero
suppresses ordinary glyphs while keeping the measured document row.
Inline Creole spans can supply their own size or color. Frame paint
and text paint resolve separately, including when a block uses both
`style` and `frameStyle`. [PlantUML style properties](https://plantuml.com/style-evolution)

```sh
npm run examples -- document-typography
```

[Typography example](../examples/document-typography.json)
