# Sequence participant boxes

A `boxes` entry groups existing Sequence participant IDs. Give it a
nonempty `participants` array and optionally a caption and style.
Membership is independent of the lifeline declarations. Every ID in
a box is a reference to one existing participant.

Two boxes can have disjoint memberships or one box can contain all
the participants of the other. Boxes with the same members use their
array order to break the nesting tie. A partial overlap and a repeated
ID report the authored box path.

```sh
node examples/sequence-box-membership.mjs
```

[Parcel scope membership example](../examples/sequence-box-membership.mjs) · [PlantUML Sequence, Participants encompass](https://plantuml.com/sequence-diagram) · [OMG UML 2.5.1 §17.3.4.1, Lifeline](https://www.omg.org/spec/UML/2.5.1/PDF)

## Measure and draw boxes

The outer boxes reserve room for their labels above the selected
participant headers. Nested boxes reserve their own caption rows.
The active font measurement sets wrapping and label clearance in
both renderers. The box spans the leftmost and rightmost member
axes, with additional padding for its outline. A hidden participant
contributes no measured span.

Style the box with a regular stroke and fill. Each logical page
keeps the shared participant axes and reuses the boxes with a
bottom edge fitted to the visible page.

```sh
npm run examples -- sequence-participant-boxes
```

[Parcel pickup and archive boxes](../examples/sequence-participant-boxes.json)

## Build boxes in JavaScript

Call `.box(participantIds, label, style)` on a Sequence builder. Give
each participant the same ID you use in messages. The caption and
style are optional. Constructor boxes and fluent boxes share the same
membership checks when you call `.build()`.

```sh
node examples/sequence-box-builder.mjs > pickup.svg
node examples/sequence-box-builder.mjs --model > pickup.json
```

[Runnable Sequence box builder](../examples/sequence-box-builder.mjs)

## Declare scopes in compact source

Use `box` and `end box` to group the participants introduced inside a
scope. Add a caption in quotes and an optional `#color` after `box`.
A first reference inside a nested scope joins every open box.
Redeclaring an existing participant moves it to the current scope
while preserving its original ID, caption, and kind. A later message
using the same participant keeps its existing scope.

```sh
npm run examples -- sequence-box-source
```

[Pickup service and controlled compartment](../examples/sequence-box-source.ink) · [PlantUML Sequence, Participants encompass](https://plantuml.com/sequence-diagram)

## Leave space between scopes

In JSON or builder options, `boxBoundaryPadding` adds that many
logical units on each side of a gap where neighboring visible
participants belong to different boxes. A shared box membership
keeps its ordinary gap. Several nested boxes can meet at the same
gap and share its added clearance. The layout keeps the same
participant axes on every selected page.

```sh
npm run examples -- sequence-box-padding
```

[Pickup and archive with extra box clearance](../examples/sequence-box-padding.json) · [PlantUML Sequence, Changing padding](https://plantuml.com/sequence-diagram)

In compact source, declare `skinparam BoxPadding 18` to set this
gap clearance for the whole Sequence. An unsigned decimal such as
`2.5` is valid, and the last global setting applies. Use `0` to
clear the added space. The source reports a warning when there are
no participant boxes to space.

```sh
npm run examples -- sequence-box-padding-source
```

[Compact BoxPadding example](../examples/sequence-box-padding-source.ink)

## Shape and shadow the outline

Use `style.cornerRadius` to round a box or `style.cornerCut` to
bevel it. A positive cut takes precedence over the radius. Drawing
limits each corner to half the shortest side of the measured box.

A positive `style.shadow` offsets the outline by that many logical
units, up to half the shorter side. The offset follows the same
outline and leaves the lifeline axes in place. A zero stroke width
omits the shadow. Each logical page fits its own box outlines.

```sh
npm run examples -- sequence-box-outlines
```

[Rounded service and beveled compartment](../examples/sequence-box-outlines.json)

## Share box appearance rules

A style rule with `"target": "box"` supplies the same defaults to
all matching participant boxes. An optional `"diagram": "sequence"`
keeps the rule scoped to Sequence drawings. Each box's inline
style takes precedence. Use its inline style to distinguish an
individual box by appearance.

```sh
npm run examples -- sequence-box-style-rules
```

[Shared box paint with an inline override](../examples/sequence-box-style-rules.json) · [PlantUML Style, Current Working Model](https://plantuml.com/style-evolution)

In compact source, use a `box` selector in a stylesheet to set the
outline and caption for the participant boxes. The sample uses
`RoundCorner 24` to set a 12-unit radius, `LineStyle 4-2` for a dash
and gap, and an inline color on the `box` command for the solid fill.

```sh
npm run examples -- sequence-box-style-source
```

[Compact box outline and caption styles](../examples/sequence-box-style-source.ink) · [PlantUML Style, Properties that can be styled](https://plantuml.com/style-evolution)
