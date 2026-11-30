# Classifier inheritance clauses

Declare a Class or Interface together with its parent classifiers. Use
commas to list multiple suppliers. Place `extends` before `implements`
when you use both keywords. A member body can follow the clauses.

```plantuml
abstract class Shipment
class Road extends Shipment implements Traceable, Assignable {
  +assign()
}
interface Traceable
interface Assignable
```

`extends` authors a Generalization. `implements` authors a Realization.
A Class implementing an Interface produces an InterfaceRealization.
An explicit supplier can occur before or after the client. When nobody
declares the supplier, an `implements` target or an Interface's
`extends` target becomes an Interface. A Class's implicit parent becomes
a Class. Each relationship keeps separate client, supplier, and
kind origins for diagnostics.

Reference an existing alias to preserve its authored identity. A quoted
display name can contain spaces or angle brackets. A comma in a quoted
list separates suppliers. Layout controls can share eligible parent arrowheads.
The same relationships appear in graph exports and use their measured
receptions in both renderers.

```sh
npm run examples -- source-classifier-clauses
```

[Runnable shipment contract](../examples/source-classifier-clauses.ink) ·
[PlantUML Class, Extends and implements](https://plantuml.com/class-diagram#extends-and-implements) ·
[OMG UML 2.5.1 §§9.2.3.2 and 10.4.3.1](https://www.omg.org/spec/UML/2.5.1/PDF)

## Keep whole names distinct from displayed rows

With the default dot namespace separator, `implements Counter::status`
can create a classifier whose whole name is `Counter::status`. A later
relationship in the same scope can refer to that classifier with its
written name. A relationship before the clause can address the displayed
`status` row of `Counter`. Use a declared alias when the two receptions
need an unambiguous spelling. With `set separator ::`, the token follows
the configured namespace path.

Run `npm run examples -- source-whole-clause-suppliers` for a
[graph with both receptions](../examples/source-whole-clause-suppliers.ink).
[PlantUML Class Diagram](https://plantuml.com/class-diagram)

## Add a clause to a Map

Declare ordered entries first, then use a flat `map Name` declaration
with the clauses in a view containing an explicit Class or Interface.
A new Map can use a flat clause by itself, with optional empty braces.
A populated Map keeps its entries and instance identity. Its
`extends` appearance is a presentation connection with an inheritance
head. Its `implements` relationship is a generic Realization.

Run `npm run examples -- source-map-inheritance-clauses` for the
[dispatch panel](../examples/source-map-inheritance-clauses.ink).
[PlantUML Map notation](https://plantuml.com/object-diagram#map-table-or-associative-array) ·
[OMG UML 2.5.1 §§7.7.3.4 and 9.2.3.2](https://www.omg.org/spec/UML/2.5.1/PDF)

## Use a clause on an Association diamond

Write `diamond Name` or `diamond "Display name" as ID` to declare a
compact Association symbol. An alias or display name preserves identity.
The diamond stays unlabeled in the drawing. The short `<> Name` form
accepts a stable name by itself. Declare the diamond before linking to it.

The long declaration supports `extends` and `implements`. The latter
produces a generic Realization. The diamond has no member body.
In JavaScript, `.classifierSymbol('diamond', 'Junction')` creates the
same kind of canonical node.

Run `npm run examples -- source-association-diamond` for the
[dispatch junction](../examples/source-association-diamond.ink).
[PlantUML Class Diagram](https://plantuml.com/class-diagram) ·
[OMG UML 2.5.1 §11.5.4](https://www.omg.org/spec/UML/2.5.1/PDF)

## Refer to mixed shapes and qualified ports

In an `allowmixing` document, a qualifier such as `Gateway.Intake`
can select the declared boundary port of a Component. The active
namespace separator also works in a quoted whole name. With
`set separator ::`, write `"Gateway::Intake"`. A bare `Intake` can
supply a separate classifier.

A clause aimed at a qualified port, a flat State or a drawing stencil
keeps the selected drawing endpoint. `implements` uses a dashed drawing
connection for those targets. An existing Component can supply a
generic Realization through `implements`.

Run `npm run examples -- source-mixed-clause-suppliers` for the
[gateway reception](../examples/source-mixed-clause-suppliers.ink).
[PlantUML Class, Extends and implements](https://plantuml.com/class-diagram#extends-and-implements) ·
[OMG UML 2.5.1 §11.3.4](https://www.omg.org/spec/UML/2.5.1/PDF)

Declare a mixed stencil before the clause when it supplies that shape.
A later Component or State declaration may update the caption while
retaining the Class identity introduced by the clause. A later
compatible classifier such as an Interface can still select the
supplier's semantic kind.

Run `npm run examples -- source-mixed-forward-suppliers` for a
[comparison of declaration order](../examples/source-mixed-forward-suppliers.ink).
[PlantUML Class Diagram](https://plantuml.com/class-diagram)
