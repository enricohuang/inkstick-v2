# Composite Structure diagrams — JSON reference

[Overview](../../composite-structure.md) · **Syntax reference** · [Examples and use cases](./examples.md)

Use canonical JSON with `type: "composite-structure"`. Compile this
complete source from the root of the [built checkout](../../quickstart.md).

<<< ../../../examples/composite-intake.json

```sh
node dist/cli.js compile examples/composite-intake.json
```

In the result, check that the connector joins `Feed.output` and
`Sort.input`. [View the rendered connection](./examples.md#connect-two-ports).

## Declare owners, parts and ports

| Task | Field | Rule |
| --- | --- | --- |
| Name a box | `nodes[].id`, `kind`, `label` | Give every box a distinct ID. The label is displayed. Use `class`, `component`, or `part` for the structural boxes. |
| Put a part inside a box | `parent: "Sort"` | The parent is the existing owner's node ID. |
| Add a named connection point | `ports` with entries such as `{ "id": "input", "side": "west" }` | A port ID belongs to one owner. The optional side selects a border for the drawing. |
| Address the connection point | `"Sort.input"` | Use the owner ID, a dot, and the local port ID. `Inspect.input` is a different endpoint. |

## Connect two endpoints

In an `edges` entry, set `from` and `to` to the IDs or qualified
port references you want to connect. Use `kind: "connector"` for a
general connection, and `kind: "delegation"` for the connection from
a boundary port to a part inside its owner. An endpoint of
`Inspect.input` requires the `input` port on `Inspect`.
[Read the complete owned-port source](./examples.md#route-a-scan-through-owned-ports).

Choose `kind: "assembly"` when modeling an assembly connection.
Other supported drawing kinds include `dependency`, `realization`,
and `view-connection`. The available interface node kinds are
`interface`, `provided-interface`, and `required-interface`.
See the [coverage matrix](https://github.com/enricohuang/inkstick-v2/blob/main/docs/coverage.md)
and [port and boundary options](https://github.com/enricohuang/inkstick-v2/blob/main/docs/boundary-ports.md).
[OMG UML 2.5.1 §§11.2–11.3](https://www.omg.org/spec/UML/2.5.1/PDF)
