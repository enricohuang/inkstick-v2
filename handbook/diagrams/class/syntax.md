# Class diagrams — Syntax

[Overview](../../class.md) · **Syntax reference** · [Examples and use cases](./examples.md)

Use compact text to declare classifiers and relationships. Inkstick also
accepts the canonical JSON model. Start with this complete input and
compile it from the root of the [built checkout](../../quickstart.md).

<<< ../../../examples/class.ink

```sh
node dist/cli.js compile examples/class.ink
```

Look for `type: "class"` and an edge with `kind: "generalization"` from
`Article` to `Entry`. [See the drawing and render command](./examples.md#declare-two-classes).

## Declare and link by ID

Use `diagram class` to select the reader explicitly. A declaration like
`class "Pickup account" as Account` gives the box a visible name and the
node an alias. Use `Account` on the relationship line. For a simple
one-word name, `class Account` supplies the node ID and caption together.
[Compact names and scopes](https://github.com/enricohuang/inkstick-v2/blob/main/docs/source-names.md)

## Declare fields and operations

Put member rows inside the declaration's braces. This example uses the
private visibility prefix `-` on the balance field and the public prefix
`+` on the operation. The field's colon introduces its type. For an
operation, the parentheses list parameters and the final colon introduces
the return type. `void` indicates an operation without a return value.

<<< ../../../examples/class-members.ink

[Member presentation and visibility marks](https://github.com/enricohuang/inkstick-v2/blob/main/docs/member-presentation.md)

## Pick a relationship

| Task | Form | Read the ends |
| --- | --- | --- |
| Specialize a more general class | `Article --\|> Entry` | The triangle points to Entry. The compiled edge kind is `generalization`. |
| Name a relation and count partners | `Account "1" --> "0..*" Reservation : holds` | The counts attach to Account and Reservation respectively. The open head points to Reservation. |
| Implement an interface | `Archive ..\|> Repository` | The dashed line points to the interface. The compiled kind is `realization`. |

These forms appear in the [worked examples](./examples.md).
[OMG UML 2.5.1 §§9.2.3.2, 10.4, and 11.5.4](https://www.omg.org/spec/UML/2.5.1/PDF) ·
[PlantUML Class syntax](https://plantuml.com/class-diagram)

## Read the compiled model

Class JSON stores declarations in `nodes` and relationship endpoints in
`edges`. A node's `id` identifies the endpoint and its `label` supplies
the caption. Association multiplicities are `sourceMultiplicity` and
`targetMultiplicity`. [Inspect the reservations model](./examples.md#inspect-the-canonical-relationship).

The [Class coverage guide](https://github.com/enricohuang/inkstick-v2/blob/main/docs/coverage.md#class)
lists supported classifiers and link forms, including specialized
association views. Check [member endpoints](https://github.com/enricohuang/inkstick-v2/blob/main/docs/member-links.md)
when a link needs to meet a visible row.
