# Interaction Overview diagrams — JSON reference

[Overview](../../interaction-overview.md) · **Syntax reference** · [Examples and use cases](./examples.md)

Use canonical JSON with `type: "interaction-overview"`. From the root of the [built checkout](../../quickstart.md),
compile this complete input to inspect the canonical model.

<<< ../../../examples/interaction-overview.json

```sh
node dist/cli.js compile examples/interaction-overview.json
```

Check that `Ready` reaches `Search` on the edge guarded by
`retry`. [Render the retry path](./examples.md#coordinate-lookup-and-confirmation).

## Declare the exchanges and decision points

| Task | Node kind | Meaning |
| --- | --- | --- |
| Identify the start and end | `initial` and `final` | The filled and circled marks at the two ends of the scenario. |
| Name an exchange | `interaction` | Draws a reference frame. Its `label` names the exchange. |
| Ask which branch to take | `decision` | A diamond whose `label` states the question. |
| Reunite alternatives | `merge` | A point where either incoming path can continue. |

Give each node a distinct `id`. In the lookup example `Search` is
the ID, and **Look up availability** is the name in the frame.
Use the corresponding Sequence view to describe its participants
and messages.

## Connect the exchanges

Use `kind: "control-flow"` in `edges`. The `from` and `to` fields
are declared node IDs. Set a `guard` string to label a condition
at a branch. An edge to an earlier exchange can represent a retry.
An edge to the final mark can end the scenario on that outcome.
[Compare retries with a declined outcome](./examples.md#finish-a-declined-reservation).

[Interaction Overview model guide](https://github.com/enricohuang/inkstick-v2/blob/main/docs/agent-reference.md#interaction-overview)
· [OMG UML 2.5.1 §§17.7 and 17.10](https://www.omg.org/spec/UML/2.5.1/PDF)
