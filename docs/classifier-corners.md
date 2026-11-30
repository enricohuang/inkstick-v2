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
