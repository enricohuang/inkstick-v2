# Association junctions in Object views

Run `npm run examples -- object-association-junction` to render an
instance-level dock handoff with three spokes. Open
`examples/object-association-junction.ink` and add one more `object` and
link to see the junction receive the new spoke without changing its ID.

The `diamond` declaration retains a caption and alias. `<> Handoff`
is shorthand when the stable name supplies the caption. With the SDK,
use `diagram('object').classifierSymbol('diamond', 'Handoff', 'Dock handoff')`
and connect the object IDs with `link` edges. Canonical JSON records the
junction as `kind: "association"` with `classifierSymbol: "diamond"`.
Set `compactLabel: true` in JSON or the builder to draw the retained
caption beside the diamond.

The spokes keep their own endpoints, direction, and paint. The junction
is a shared graphic for an Association in this drawing. Native UML
association models and their end Properties use the semantic workspace API.
[Runnable Object example](../examples/object-association-junction.ink) · [OMG UML 2.5.1 §11.5.4](https://www.omg.org/spec/UML/2.5.1/PDF) · [PlantUML Class association notation](https://plantuml.com/class-diagram)
