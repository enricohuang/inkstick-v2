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
