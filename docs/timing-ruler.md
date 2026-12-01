# Timing ruler styles

Run `npm run examples -- timing-ruler`. Three manual tick marks show the
scan, review, and release of a dock inspection. Their captions use the
bundled monospaced face. Two close marks give their labels separate rows.

Set `timeAxisStyle` on a canonical Timing diagram or pass it to
`diagram('timing', options)`. Use `color`, `strokeGradient`, `width`,
and `dash` to draw the horizontal ruler and tick marks. A `timeline`
style rule scopes defaults to the same role. Use `text` to style the
measured tick labels and unit caption. A width of zero clears the rule
and marks while retaining their labels. A hidden axis omits all three.

Use a `timeTicks` array with `timeAxis: 'manual'` to name occurrences.
Changing their display labels leaves the time values and their marks
at the same positions.

An automatic ruler chooses a decimal step from the observed duration.
Ticks start at the first time value and continue at that step through
the window. An explicit `scale` can set the step and its displayed
distance. Run `npm run examples -- timing-automatic-ruler` to see an
automatic ruler for a short signed window.

In compact source, style the `timeline` role directly or nest it under
`timingDiagram`, `root`, or `element`. `LineColor` uses a literal color
or the first stop of a source gradient. `LineThickness` uses an absolute
finite width. A numeric `LineStyle` gives the dash and gap lengths.
Font and hyperlink properties apply to tick labels and the unit caption.
Other properties on this role produce a located warning when they have
no ruler effect.

Run `npm run examples -- timing-ruler-source` to render the compact
version in both styles.

[Compact example](../examples/timing-ruler-source.ink) · [PlantUML Style, Properties that can be styled](https://plantuml.com/style-evolution#faebbd3c7bf835b5)

[Runnable example](../examples/timing-ruler.json) · [PlantUML Timing, Manage time axis labels](https://plantuml.com/timing-diagram#manage-time-axis-labels) · [OMG UML 2.5.1 §17.11](https://www.omg.org/spec/UML/2.5.1/PDF)
