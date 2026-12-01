# Document frame corners and shadows

Use `cornerRadius` for a rounded corner or `cornerCut` for a diagonal
corner on a painted document frame. The value is a logical distance.
A positive cut takes precedence when both are present. The measured
frame bounds cap the distance and reserve clearance around the caption.

Give the frame a positive `shadow` to draw its silhouette behind it.
A shadow follows the frame outline and contributes to the visible sheet
bounds. Header, title, caption, legend, footer and notice frames share
these properties. Title frames use `titleFrameStyle`. The other roles use
the block's `frameStyle` or a matching frame style rule.

```sh
npm run examples -- canonical-document-frame-shapes
```

[Dispatch record example](../examples/canonical-document-frame-shapes.json) · [SVG 2 §9.3.7, Quadratic Bézier commands](https://www.w3.org/TR/SVG2/paths.html#PathDataQuadraticBezierCommands)
