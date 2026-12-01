# Author compact Sequence messages

## Participant identities

Give a displayed participant caption a stable alias with `as`. A bare
participant reference can establish its identity at first use. Keywords
such as `participant`, `activate` and `autonumber` accept case variants.
References and display captions retain their authored spelling.

```sh
node dist/cli.js compile examples/sequence-display-names-source.ink
node dist/cli.js compile examples/sequence-stereotype-controls-source.ink
```

## Arrows and arrival rows

Write `Desk -> Review : Check the receipt` for a call and
`Desk <-- Review : Confirm the receipt` for its reverse. One omitted
operand selects a boundary. A bracketed shaft option can change style
while the message's source and target remain the same.

Prefix a supported parallel row with `&`. The renderer measures
clearance for overlapping shafts and keeps the source event order.

```sh
npm run examples -- sequence-arrow-options sequence-parallel-source
node examples/sequence-boundary-builder.mjs
```

[Parallel messages](sequence-parallel-messages.md) · [Boundary messages](sequence-boundary-builder.md)

## Captions and numbering

Use `!pragma sequenceMessageSpan on` for diagram-wide caption space.
Use `skinparam responseMessageBelowArrow true` to place the captions of
eligible reversed arrows beneath their shafts. `autonumber` starts,
pauses, resumes or changes the display format of the sequence count.
Set the locale when formatting currency signs for a particular territory.

```sh
npm run examples -- sequence-caption-spans-source sequence-response-captions
node dist/cli.js render examples/sequence-numbering-territory.ink --locale fr-FR -o output/numbered.svg
```

[Sequence numbering](number-formats.md) · [Sequence view controls](sequence-source-views.md) ·
[PlantUML Sequence syntax](https://plantuml.com/sequence-diagram)
