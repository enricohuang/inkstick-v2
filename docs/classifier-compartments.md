# Ordered classifier compartments

Use `memberCompartments` when fields, methods, and prose should appear in
a particular order. Each entry carries a title, a separator style, and
its rows. The `attribute` and `operation` rows accept the shared member
form with optional visibility, type, and link. A `literal` row supplies
display prose. Constraints remain in the classifier's `constraints` array.

Use `memberTextStyle` for a classifier's member defaults. A typed
attribute or operation can override individual values with its own
`textStyle`. Use `bodyTextStyles` with zero-based body indices for
opaque rows, or `textStyle` on a literal row in an ordered
compartment. The selected face is measured with the caption and
the row keeps its model and link identity.

Run `npm run examples -- classifier-row-typography` for a tracking
field, confirmation operation and receipt reminder with separate
typography. [Runnable row example](../examples/classifier-row-typography.json)

The separator can be `none`, `solid`, `dotted`, `double`, or `thin`.
The title fits into an opening in the separator. Its placement and the body
rows use the renderer's measured text widths and heights.

Drawing XMI retains field and method rows in their authored order. Row
identities follow their compartment and row indices, so view filtering or
line wrapping has no effect on the exported identities.

In compact source, a member body uses `--`, `..`, `==`, or `__`
to start a section. Match the opening and closing marks to give it a
title, as in `.. Tracking fields ..`. The section preserves fields
and methods in the order you wrote them.

```js
import { diagram, renderSvg } from '@inkstick/core';

const record = diagram('class').class('Record', 'Dispatch record', {
  memberCompartments: [{
    title: 'Tracking fields',
    separator: 'dotted',
    rows: [{ kind: 'attribute', member: { name: 'receipt', type: 'String' } }],
  }],
});

const svg = await renderSvg(record);
```

Run `npm run examples -- ordered-classifier-compartments` for the
[multi-compartment JSON example](../examples/ordered-classifier-compartments.json).
Run `npm run examples -- source-member-compartments` for the
[compact source example](../examples/source-member-compartments.ink).

UML 2.5.1 §9.2.4.1 defines the classifier box and its compartments.
The separator variants follow PlantUML Class, “Advanced class body”.
[OMG UML 2.5.1](https://www.omg.org/spec/UML/2.5.1/PDF) · [PlantUML Class diagrams](https://plantuml.com/class-diagram)

## Compact row alignment

End a field, method or literal row with `\l` or `\r` to align its
caption left or right. The same controls can break a caption into lines.
The final control sets the alignment of the whole row. A doubled
backslash displays a literal backslash. Use `textStyle.alignment` for a
typed canonical member and `bodyTextStyles` for an opaque body row.

Run `npm run examples -- classifier-row-controls` for a Class and
Enumeration with independently aligned rows. [Compact parcel review example](../examples/classifier-row-controls.ink) · [PlantUML Newline](https://plantuml.com/newline)

## Classifier name padding

Set `headerPadding` to a distance or to an object with `top`, `right`,
`bottom` and `left`. The inset applies to the name and lets stereotype
rows keep their usual spacing. Individual padding wins over
`style.padding`. A `node-header` rule takes precedence over matching
`node` or `element` rules.

Run `npm run examples -- classifier-heading-padding` for a Class
with asymmetric name padding and a Class with uniform padding.
[Parcel intake cards](../examples/classifier-heading-padding.json) · [PlantUML style properties](https://plantuml.com/style-evolution)

## Header fill

Use `headerFillStyle` on an individual classifier, or apply a
`node-header-fill` style rule. The section accepts a color or gradient,
a fill pattern, and roughness. Its paint stops at the compartment
divider and follows the outer corners of the Classifier box. Use the
main node style for the outline and member compartment fill. Inline
node paint overrides style rule defaults. Use an explicit
`headerFillStyle` when the header should override an inline body color.

Run `npm run examples -- classifier-heading-fill` for solid and gradient
heading fills. [Parcel custody cards](../examples/classifier-heading-fill.json) · [PlantUML Class styles](https://plantuml.com/class-diagram)

In compact source, use `class { header { BackgroundColor COLOR } }`
for a Classifier header alone. `classDiagram header` and
`objectDiagram header` select headers in their families. A global
`header` block can style the document header as well. Use a font
property in the same block to select header text independently of the
members. Later source rules can replace earlier fill defaults.

Run `npm run examples -- classifier-header-source` to render the
separate caption and member regions. [Compact transfer receipt](../examples/classifier-header-source.ink) · [PlantUML scoped styles](https://plantuml.com/style-evolution)
Write `#COLOR` after a Classifier name for simple background paint,
or use semicolon-separated `back:`, `header:`, `line:` and `text:`
properties. For example, `#back:Wheat;header:LightBlue;line:SteelBlue`
sets three independent fills and strokes. `##[dashed]SteelBlue`
sets the compact border. Reopening the classifier replaces its inline
paint and keeps existing member rows and connections.

Run `npm run examples -- classifier-inline-paint` to render the
[warehouse receipt](../examples/classifier-inline-paint.ink) in both
drawing styles. [PlantUML inline Class styles](https://plantuml.com/class-diagram)

## Object heading and slot fonts

Use `ObjectFont` or `ObjectAttributeFont` with a `Name`, `Size`,
`Style`, or `Color` suffix to style ordinary Object headings and slots.
Both forms share the same cascade in compact source. A named
`skinparam object` block also accepts the corresponding `Font` and
`AttributeFont` fields. Stereotype labels, Map cells, and JSON panels
use their own caption roles.

```sh
npm run examples -- object-caption-fonts
```

[Cart instance and archive map](../examples/object-caption-fonts.ink)
· [PlantUML Object, Adding fields](https://plantuml.com/object-diagram)
· [PlantUML Skinparam](https://plantuml.com/skinparam)

## Reopening named elements

A Package, named circle, or flat classifier declaration keeps its
first heading when reopened. A later multiline classifier body can
set a new heading with a quoted caption and add members. An inline
body keeps the earlier heading. The manifest archive example keeps
the Package and circle headings and updates the reopened Class.
[Manifest archive example](../examples/reopened-structural-headings.ink)

```sh
npm run examples -- reopened-structural-headings
```

[PlantUML Class, Declarative element](https://plantuml.com/class-diagram#96f154df2bc1cb46)
