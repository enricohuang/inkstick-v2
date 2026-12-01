# Timing track headings

Run `npm run examples -- timing-track-headings`. The example gives both
track headings a shared style and the Release desk heading an inline
size and color. Its link opens the dock inspection guide.

Use `tracks[].style.text` to set the heading font, size, ink, and wrapping.
Set `selector.target` to `track` and `selector.diagram` to `timing` to share
defaults. Select a stable track `id` or a signal `kind` such as `robust`.
The heading wraps and reserves space with the same metrics used to draw it.

The canonical `id` still identifies signal occurrences. Use the same
track fields with the `diagram('timing').signal(...)` builder. An optional
`link` is attached to the heading caption, including when the heading
uses the identifier as its default label.

[Runnable example](../examples/timing-track-headings.json) · [PlantUML Timing, Declaring element or participant](https://plantuml.com/timing-diagram) · [SVG 2 §16.2 links](https://www.w3.org/TR/SVG2/linking.html#Links)
