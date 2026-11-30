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

## InteractionUse reference appearance

A reference uses the same appearance options. Apply its tab color and
typography through `headerStyle`, and set the referenced caption's
face through `labelTextStyle`. The frame follows the covered lifelines,
and the caption and tab reserve their own measured space. Whole-frame
and caption links remain independently navigable.

```sh
npm run examples -- sequence-reference-appearance
```

[Styled and linked parcel reference](../examples/sequence-reference-appearance.json) · [OMG UML 2.5.1 §17.7.4, InteractionUse notation](https://www.omg.org/spec/UML/2.5.1/PDF)
