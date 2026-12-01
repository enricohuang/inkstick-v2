# Timing duration bands

Run `npm run examples -- timing-duration-bands` to draw three local
durations and a cross-track one. `Check seal` and `File copy` occupy
disjoint time ranges and can share a line. `Confirm release` overlaps
`Check seal` and sits in a separate band.

A cross-track duration occupies the band of the earlier displayed track.
Its directed contacts still follow the authored `from` and `to`, including
when `from` is on a lower track. A bottom note reserves its own space before
the duration captions. The ruler sits below the final track's annotations.

Open `examples/timing-duration-bands.json` and move `File copy` to an
overlapping range. Re-render to see the band allocation change.
Use `layout.constraintBands` in the SDK to inspect each authored constraint's
index, line position and measured caption height.

[Runnable example](../examples/timing-duration-bands.json) · [Timing paint controls](timing-constraint-styles.md) · [OMG UML 2.5.1 §§8.6.2 and 17.11.1.1](https://www.omg.org/spec/UML/2.5.1/PDF)
