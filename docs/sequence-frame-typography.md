# Sequence frame typography

A Sequence group, partition, or CombinedFragment can set three
appearance fields through JSON or the builder. Use `style.text` as
the shared caption face. Use `headerStyle.text` on the tab, and
`labelTextStyle` on the detail caption and guards. An operand's
own text style takes precedence on its guard. The renderer measures
each caption with the face it uses to draw it.

```sh
npm run examples -- sequence-frame-typography
```

The SDK exposes `SequenceFrameOptionsSchema` and the
`SequenceFrameOptions` type. Use the same object in the
`.group()`, `.partition()`, or `.fragment()` options.

[Parcel pickup and alternative routes](../examples/sequence-frame-typography.json) · [OMG UML 2.5.1 §§17.6.3–17.6.4.3](https://www.omg.org/spec/UML/2.5.1/PDF) · [PlantUML Sequence, Grouping message](https://plantuml.com/sequence-diagram)
