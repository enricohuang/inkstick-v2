# Timing signal paint

In compact Timing source, add a `<<style>>` qualifier to identify a
signal's reusable appearance. A qualified name can appear on either
side of the alias. For a clock, put the qualifier after its complete
`with period` configuration. One trimmed qualifier selects the signal
style. A qualifier inside a quoted heading stays in the caption.

Write a final `#color` on a robust, concise or rectangle declaration
to paint its whole panel. A gradient such as `#red-blue` uses the same
surface. Use JSON or a builder for binary, analog or clock panels.
Run `npm run examples -- timing-track-source-appearance` to render the
seal check with a colored panel and independent signal class names.

[Compact Timing example](../examples/timing-track-source-appearance.ink) · [PlantUML Timing, Adding color and Applying Colors to specific lines](https://plantuml.com/timing-diagram)

In a `timingDiagram` style block, use `.review` to style signals
marked `<<review>>`. Put the class inside a mode such as `concise`
to limit the rule to that mode. `LineColor`, `LineThickness` and
`LineStyle` style the trace or cell outline. `BackgroundColor`
fills cells and other signal surfaces that accept fill. Font properties
apply to the measured signal caption. Style a point note through
the `note` role and the ruler through `timeline`.

Run `npm run examples -- timing-signal-css` to style a sealed-record
caption and its point note. [Signal CSS example](../examples/timing-signal-css.ink)

Run `npm run examples -- timing-signal-paint`. The latch starts with the
shared navy stroke. Its next sample paints the trace purple. The permit
ribbon has two filled faces with a gap guide between them.

Use `tracks[].signalStyle` for the signal pen and ribbon fill. To share
paint, qualify a `signal` rule with `selector.stereotype` and list the
matching names in `tracks[].styleClasses`. A rule can also select a track
ID, mode, and diagram family. An explicit sample's `style` overrides
the applicable signal paint for that sample.

Use `tracks[].style.text` for headings. The same track options work in
canonical JSON and `diagram('timing').signal(...)`. Paint and style classes
leave the stable track ID, state values, and sample times available to
messages and duration constraints.

[Runnable example](../examples/timing-signal-paint.json) · [Timing track headings](timing-track-headings.md) · [PlantUML Timing, Applying Colors to specific lines](https://plantuml.com/timing-diagram)
