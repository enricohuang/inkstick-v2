# Timing signal paint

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
