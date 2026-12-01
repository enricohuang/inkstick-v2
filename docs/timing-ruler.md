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

[Runnable example](../examples/timing-ruler.json) · [PlantUML Timing, Manage time axis labels](https://plantuml.com/timing-diagram#manage-time-axis-labels) · [OMG UML 2.5.1 §17.11](https://www.omg.org/spec/UML/2.5.1/PDF)
