<script setup>
import assembly from '../../../docs/previews/component-assembly.png';
import figure1 from '../../../docs/previews/component.png';
import figure2 from '../../../docs/previews/component-interfaces.png';
</script>

# Component diagrams — Examples and use cases

[Overview](../../component.md) · [Syntax reference](./syntax.md) · **Examples**

- [Show a worker using a queue](#show-a-worker-and-its-dependencies)
- [Tell an offered API from a required API](#distinguish-provided-and-required-interfaces)
- [Wire a publisher to a receiver](#connect-a-publisher-to-a-receiver)

Run the commands from the root of the [built checkout](../../quickstart.md).

## Show a worker and its dependencies

<<< ../../../examples/component.ink

```sh
node dist/cli.js render examples/component.ink --renderer inkstick --scale 2 --no-metadata -o output/component.png
```

<DiagramFigure :src="figure1" :width="350"
  alt="Picker is inside the Fulfillment component and has a labeled Enqueue dependency to Work queue. A dependency points from Work queue to the Dispatch contract artifact."
  caption="The larger component contains Picker. The arrows name its dependency on the queue and the queue’s dependency on the contract." />

Find Picker inside Fulfillment. The braces in `component Fulfillment { ... }`
give Picker that visual container. Follow the Enqueue arrow from Picker
to the Work queue. The short declaration `[Work queue] as Queue` names the
destination. The next arrow reaches the Dispatch contract, drawn as an
artifact because it describes a file or deliverable. Both arrows are
dependencies in this model.

The line `skinparam componentStyle uml1` chooses the tabbed component
shape. See the notation guide for other drawing styles.
[Component notation guide](https://github.com/enricohuang/inkstick-v2/blob/main/docs/component-notation.md)

## Distinguish provided and required interfaces

A component can offer a contract, such as an API that lets callers request
approval. It can also need a contract from another component. An
**interface** names such a contract. Look for a circle for an offered
interface and an open socket for a required one.

<<< ../../../examples/component-interfaces.json

```sh
node dist/cli.js render examples/component-interfaces.json --renderer inkstick --scale 2 --no-metadata -o output/component-interfaces.png
```

<DiagramFigure :src="figure2" :width="504"
  alt="Payment gateway connects to a circular ball called Approval API. Checkout connects to an open socket called Currency rates."
  caption="The ball is an interface Payment gateway provides. The open socket is one Checkout requires." />

Use `provided-interface` and `required-interface` for the two symbols.
The `connector` edges use the IDs of the owning component and the interface
node. Read each connector as an attachment to its own component. Approval
API is offered by Payment gateway, and Currency rates is needed by Checkout.
An assembly can join an offered interface to a compatible required one.
See the
[interface builder example](https://github.com/enricohuang/inkstick-v2/blob/main/docs/interface-realization-builder.md)
and [Composite Structure chapter](../../composite-structure.md) for interface and connection details.

## Connect a publisher to a receiver

Connect the parcel events publisher to notifications at specific ports.
The assembly shows which ports are joined.

<<< ../../../examples/component-assembly.json

```sh
node dist/cli.js render examples/component-assembly.json --renderer inkstick --scale 2 --no-metadata -o output/component-assembly.png
```

<DiagramFigure :src="assembly" :width="650"
  alt="Parcel events and Notifications are joined by an assembly connection touching square ports on both components."
  caption="The assembly connects the port owned by Parcel events to the port owned by Notifications." />

Read `Events.publish` as the `publish` port on the component with
ID `Events`. Read `Notify.receive` the same way. This specifies
exactly which connection points are assembled even if the units have
other ports. To show messages sent over the connection, use a
[Sequence diagram](../../sequence.md).
