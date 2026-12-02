# Component diagrams — Syntax

[Overview](../../component.md) · **Syntax reference** · [Examples and use cases](./examples.md)

Use compact text for software units and the connections between them. From the root of the [built checkout](../../quickstart.md),
compile this complete input to inspect the canonical model.

<<< ../../../examples/component.ink

```sh
node dist/cli.js compile examples/component.ink
```

Find `Picker` inside `Fulfillment`, and the dependency from `Picker`
to `Queue` labeled Enqueue. [Render the worker and queue](./examples.md#show-a-worker-and-its-dependencies).

## Declare components and artifacts

Use `component Fulfillment { ... }` to enclose declarations inside a
component. `[Work queue] as Queue` declares a named component with a
short link ID. `artifact "Dispatch contract" as Contract` declares an
artifact, such as a file or deliverable, and gives it its own link ID.

`skinparam componentStyle uml1` changes the shape of a component in
this example. The containers and arrows keep their compiled identities.
[Component display options](https://github.com/enricohuang/inkstick-v2/blob/main/docs/component-notation.md)

## Specify dependencies and contracts

| Task | Form | Meaning |
| --- | --- | --- |
| Show a worker that uses a queue | `Picker --> Queue : Enqueue` | A dependency from Picker to Queue with a caption. |
| Attach a provided or required interface | JSON `provided-interface` or `required-interface` with a `connector` | Set the component and interface IDs as endpoints. The interface kind chooses the ball or socket. |
| Connect two owned endpoints | JSON `assembly` edge with `Events.publish` and `Notify.receive` | Each endpoint uses the component ID and one of its port IDs. |

See the [interface marks](./examples.md#distinguish-provided-and-required-interfaces)
and the [port assembly](./examples.md#connect-a-publisher-to-a-receiver)
for complete JSON. Compact `interface` and `()` declarations have
their own supported forms.
[Component coverage](https://github.com/enricohuang/inkstick-v2/blob/main/docs/coverage.md)
· [PlantUML Component syntax](https://plantuml.com/component-diagram)
