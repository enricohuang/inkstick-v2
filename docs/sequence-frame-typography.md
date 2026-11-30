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

## Shape the frame outline

Use `style.cornerRadius` for rounded corners and `style.cornerCut`
for beveled corners. A positive cut takes precedence. The group or
fragment outline clips the tab and the operand fills. A reference
uses its own outline for the tab. Set `style.shadow` to give the
measured frame a passive silhouette with a capped offset.

```sh
npm run examples -- sequence-frame-corners-and-shadows
```

[Pickup alternatives with rounded and beveled frames](../examples/sequence-frame-corners-and-shadows.json)

## Share appearance by role

Use `frame` and `reference` rules for bodies, and `frame-tab` or
`reference-tab` for tab paint. Use the matching `-header` and
`-label` targets to choose caption typography. An `operand` rule
supplies the band background and guard face. The JSON example
uses both a shared band background and an inline override.

```sh
npm run examples -- sequence-frame-style-roles
```

[Shared body, tab, caption and operand roles](../examples/sequence-frame-style-roles.json)

Compact stylesheets use `sequenceDiagram { group { … } }` for
ordinary group and fragment frames. Set `groupHeader` for the tab
paint and heading face. Group font properties style the detail
caption and operand guards. `RoundCorner` sets the frame diameter and
`Shadowing` sets its offset.

```sh
npm run examples -- sequence-group-style-source
```

[Compact group body and tab styles](../examples/sequence-group-style-source.ink) · [PlantUML Sequence, Color a group message](https://plantuml.com/sequence-diagram)

A global `group` paint creates a structural node rule and a Sequence
frame default. Use `sequenceDiagram` around a later rule to target the
Sequence body. The Group rules for its tab and body do not select the
full-width `partition` notation.

```sh
npm run examples -- sequence-group-family-scopes
```

[Scoped tool request Group and Inventory partition](../examples/sequence-group-family-scopes.ink) · [PlantUML Style, Current Working Model](https://plantuml.com/style-evolution)

## Compact references and the diagram mainframe

Use `reference` for an InteractionUse enclosure and its caption.
Use `referenceHeader` for its painted tab and heading, and
`mainframe` for the outer frame and its heading. A `header` block
nested inside `reference` is equivalent to `referenceHeader`.
`RoundCorner` on `reference` and `mainframe` uses diameter, while
canonical `cornerRadius` uses radius.

```sh
npm run examples -- sequence-reference-mainframe-style-source
```

[Parcel handoff reference example](../examples/sequence-reference-mainframe-style-source.ink) · [PlantUML Sequence reference](https://plantuml.com/sequence-diagram) · [PlantUML mainframe](https://plantuml.com/commons)

## Legacy Sequence frame skin parameters

In a `skinparam sequence` block, use `GroupBackgroundColor` for
Group tabs and `GroupBodyBackgroundColor` for the enclosure. Use
`ReferenceBackgroundColor` and `ReferenceHeaderBackgroundColor` for
reference bodies and tabs. Both shapes accept `BorderColor` through
their own prefix. The same settings work as flat `SequenceGroup…`
and `SequenceReference…` declarations. A later scoped stylesheet can
replace an earlier paint.

```sh
npm run examples -- sequence-legacy-frame-style
```

[Paint the tool return workflow](../examples/sequence-legacy-frame-style.ink) · [PlantUML Skinparam, Nested](https://plantuml.com/skinparam)
