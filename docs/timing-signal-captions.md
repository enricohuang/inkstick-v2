# Timing signal captions

Run `npm run examples -- timing-signal-captions`. The desk's display
labels use scoped signal typography. The signed slip uses a local
caption style on the sample at time `10`.

Set `signalStyle.text` to measure and paint the state or value captions.
Unspecified fields inherit from the track style. Set `stateLabels` to
choose human-readable captions for stable categorical state names.
For concise and rectangle tracks, `initialStyle.text`, `prelude.style.text`
and `changes[].style.text` can override individual cell captions.

With the fluent Timing builder, pass a track's heading and panel style as
the fifth `track()` argument. Pass an individual sample's style as the
fourth `change()` argument. The same style fields are available through
`signal()`.

```sh
node examples/timing-builder-styles.mjs | node dist/cli.js render - --format svg -o output/timing-builder-styles.svg
```

[Runnable builder](../examples/timing-builder-styles.mjs)

Open `examples/timing-signal-captions.json` and increase the signed slip's
caption size. The cell band grows as needed and the transition stays at
time `10`. The canonical JSON and `signal(...)` builder keep the same
state and time data for messages and constraints.

[Runnable example](../examples/timing-signal-captions.json) · [Timing signal paint](timing-signal-paint.md) · [OMG UML 2.5.1 §17.11.1.1](https://www.omg.org/spec/UML/2.5.1/PDF)

A high-frequency clock can use a bounded envelope for its repeated
cycles. Its summary uses the measured `signalStyle.text` and exposes the
explicit onset alongside the period, pulse and phase offset. Queries
still resolve the clock's instantaneous value. Run `npm run examples --
timing-clock-envelope-style` for a carrier with separate onset and phase.

[Styled envelope example](../examples/timing-clock-envelope-style.json)
