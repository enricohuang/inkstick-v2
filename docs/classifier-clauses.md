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
