# Timing plot guides

Run `npm run examples -- timing-plot-guides`. The teal guides mark when
the dock closes and when the recorder acknowledges the event. The navy
ruler below them uses a separate pen.

Set `timeGridStyle` on the Timing model or in the options passed to the
Timing builder. It accepts `color`, `width`, `line`, `dash`, and
`roughness`. A zero width clears guide paint. Guide positions follow the
automatic or manual ticks. Hiding the axis clears guides as well as the
ruler and captions. Use [`timeAxisStyle`](timing-ruler.md) for those ruler
and caption settings.

[Runnable example](../examples/timing-plot-guides.json) · [OMG UML 2.5.1 §17.11](https://www.omg.org/spec/UML/2.5.1/PDF)
