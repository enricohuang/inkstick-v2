# Object diagrams — Syntax

[Overview](../../object.md) · **Syntax reference** · [Examples and use cases](./examples.md)

Use compact text or canonical JSON for snapshots. From the root of the [built checkout](../../quickstart.md),
compile this complete input to inspect the canonical model.

<<< ../../../examples/object.ink

```sh
node dist/cli.js compile examples/object.ink
```

The model contains Object nodes for `cart` and `item` and a Link
between them. [View the rendered cart](./examples.md#show-a-cart-at-checkout).

## Name an instance and give it values

| Task | Compact form | Meaning |
| --- | --- | --- |
| Name the object and show its class | `object "cart : Cart" as cart` | The quoted header displays the instance and type. The final alias identifies this node in source. |
| Record a slot value | `quantity = 2` inside the object's braces | The row records the value of `quantity` for this cart. |
| Connect the instances | `cart - item` | The compiler uses those two IDs on a `link` edge. |

For several instances of a class, give each instance a different ID
and the appropriate name in its header.
[See the reservation snapshot](./examples.md#see-a-reservation-as-a-snapshot).

## Look up link and slot variants

Canonical `object` JSON uses `nodes` and `edges`. For a link displayed
with an association, aggregation or composition mark, use the
documented `linkNotation` options. For model queries that associate
instance slots with declared properties, use the native instance-slot
workflow.
[Link notation](https://github.com/enricohuang/inkstick-v2/blob/main/docs/object-link-views.md)
· [Native slots](https://github.com/enricohuang/inkstick-v2/blob/main/docs/semantic-resources.md#instance-slots)

[OMG UML 2.5.1 §9.8](https://www.omg.org/spec/UML/2.5.1/PDF) ·
[PlantUML Object syntax](https://plantuml.com/object-diagram)
