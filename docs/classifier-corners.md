# Classifier corners

Set `style.cornerRadius` or `style.cornerCut` on a Class or Object
box. These are finite nonnegative drawing distances. A positive
cut takes precedence over a radius. Set the cut to zero to let an
inherited radius show. Use either the inline style or a style rule
with target `node` or `element`.

The model retains the requested distances. Drawing caps the corner
at half the shorter side of the placed classifier body. Measured
caption clearance keeps names and members inside the outline. The
same outline sets connector contacts and positions port squares.
A template signature keeps its own box.

```sh
npm run examples -- classifier-corners
```

[Receipt handoff Class example](../examples/classifier-corners.json) · [SVG 2 §9.3.7, Quadratic Bézier commands](https://www.w3.org/TR/SVG2/paths.html#PathDataQuadraticBezierCommands) · [OMG UML 2.5.1 §§7.3.4 and 11.3.4](https://www.omg.org/spec/UML/2.5.1/PDF)

### Compact source

Use `RoundCorner 36` inside a `class` or `object` style block
for an 18-unit radius. A later declaration or a more specific
stereotype selector can set `RoundCorner 0`. The Class and Object
roles use the whole box. A declaration on a Class header or
`DiagonalCorner` on either role reports an inactive style warning.
Use the canonical cut field to trim those boxes.

The compatible reader keeps digits and decimal points. For example,
`-20px` yields a 10-unit radius and a warning. A malformed decimal
such as `1.2.3` reports a syntax error at the property.

```sh
npm run examples -- source-classifier-corners
```

[Receipt stylesheet example](../examples/source-classifier-corners.ink) · [PlantUML Style properties](https://plantuml.com/style-evolution#faebbd3c7bf835b5) · [PlantUML 1.2026.8](https://github.com/plantuml/plantuml/releases/tag/v1.2026.8)

## Classifier shadows

Use `style.shadow` to offset the classifier body silhouette. A rule
can set the distance for several boxes and an inline `0` clears it
on one box. Rounded and cut boxes reuse their measured outline.
Template tabs, port squares, spots and captions keep their own
geometry. The passive paint has no link or hit target.

Hollow boxes cast the outline. Filled boxes cast the fill and
outline. The distance is capped at half the shorter side of the
measured owner and the export bounds include the offset. Routes
and seeded paint retain their geometry.

```sh
npm run examples -- classifier-shadows
```

[Classifier shadow example](../examples/classifier-shadows.json) · [SVG 2 §13, Painting](https://www.w3.org/TR/SVG2/painting.html)

In compact source, set `Shadowing` in the `class` or `object`
box role. A stereotype scope can override the distance on a
matching box. For example, `class { .signed { Shadowing 0; } }`
clears a previous Class shadow for boxes with that stereotype.
Use `classDiagram` or `objectDiagram` to restrict the family.

The same numeric normalization and located diagnostics apply as
for [compact symbol shadows](compact-circle-paints.md#compact-symbol-shadows).
Header declarations have their own style scope.

```sh
npm run examples -- source-classifier-shadows
```

[Receipt archive stylesheet](../examples/source-classifier-shadows.ink) · [PlantUML Style](https://plantuml.com/style) · [PlantUML 1.2026.8](https://github.com/plantuml/plantuml/releases/tag/v1.2026.8)
