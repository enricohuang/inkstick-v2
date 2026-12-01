# Relationship and message paint

`EdgeStyleSchema` validates the shared stroke, caption and endpoint
paint options. Use `GraphEdgeStyleSchema` for a Graph relationship with
an explicit `headColor` or several painted `parallel.shafts`. Every
shaft has the same canonical relationship ends.

```sh
npm run examples -- shared-edge-styles
```

Pass the parsed style through the `style` option on `.connect()` or
`.message()`. Set `headGradient: null` to give the endpoint scalar paint.
An omitted value inherits the shaft gradient. `width: 0` suppresses
the shaft stroke while leaving the caption and separately painted glyphs.

[Inventory update with two shafts](../examples/shared-edge-styles.json) · [SVG 2 §13.5, Stroke properties](https://www.w3.org/TR/SVG2/painting.html#StrokeProperties)
