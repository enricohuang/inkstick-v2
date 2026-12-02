# Use Case diagrams — Syntax

[Overview](../../use-case.md) · **Syntax reference** · [Examples and use cases](./examples.md)

Use compact text for actors, boundaries, goals and their relationships. From the root of the [built checkout](../../quickstart.md),
compile this complete input to inspect the canonical model.

<<< ../../../examples/use-case.ink

```sh
node dist/cli.js compile examples/use-case.ink
```

Find the `actor` node with ID `Recipient` and the `include` edge from
`Collect` to `Verify`. [View the locker use cases](./examples.md#show-the-recipient-s-goals).

## Name actors, subjects and use cases

`actor Recipient` gives the external role its name and ID.
`rectangle "Parcel locker" as Locker { ... }` encloses declarations in
the subject of this example. Inside it, `(Collect parcel) as Collect`
and `usecase "Verify pickup code" as Verify` use two supported
ways to declare an oval with a short ID.

## Connect participation and behavior

| Task | Form | Endpoints |
| --- | --- | --- |
| Show who participates | `Recipient -- Collect` | Actor and use case. This line is an association. |
| Use shared behavior | `Collect ..> Verify : <<include>>` | Including use case to included use case. |
| Add optional behavior | `Help ..> Collect : extends` | Extending use case to extended use case. |
| Supply a condition on the extension | JSON `kind: "extend"` with `guard: "code rejected"` | The same endpoints, with a condition on the edge. |

[See the guarded Extend source](./examples.md#extend-collection-when-a-code-is-rejected).
Use `parent` on JSON use cases to identify the subject boundary by ID.
[OMG UML 2.5.1 §§18.1–18.2](https://www.omg.org/spec/UML/2.5.1/PDF) ·
[PlantUML Use Case syntax](https://plantuml.com/use-case-diagram)
