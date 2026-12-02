<script setup>
import figure1 from '../docs/previews/component.png';
import figure2 from '../docs/previews/component-interfaces.png';
</script>

# Component diagrams

Use a Component diagram to show software units, their dependencies, and the interfaces they expose or require. The first example follows a worker that places orders on a queue. The second focuses on interface symbols.

## Show a worker and its dependencies

Run the commands from the [built checkout](./quickstart.md).

<<< ../examples/component.ink

```sh
node dist/cli.js render examples/component.ink --renderer inkstick --scale 2 --no-metadata -o output/component.png
```

<DiagramFigure :src="figure1" :width="350"
  alt="Picker is inside the Fulfillment component and has a labeled Enqueue dependency to Work queue. A dependency points from Work queue to the Dispatch contract artifact."
  caption="The larger component contains Picker. The arrows name its dependency on the queue and the queue’s dependency on the contract." />

`component Fulfillment { ... }` gives Picker a visual container.
`[Work queue] as Queue` is a short component declaration and
`artifact "Dispatch contract" as Contract` draws the contract as an
artifact. The `Enqueue` caption describes the dependency. This reader
compiles both arrows to `dependency` edges in this example.
`skinparam componentStyle uml1` selects the tabbed component stencil
for the drawing. The edition is selected separately.
[Component notation guide](https://github.com/enricohuang/inkstick-v2/blob/main/docs/component-notation.md)

## Distinguish provided and required interfaces

This JSON example gives the ball and socket distinct node kinds and connects each to its component.

<<< ../examples/component-interfaces.json

```sh
node dist/cli.js render examples/component-interfaces.json --renderer inkstick --scale 2 --no-metadata -o output/component-interfaces.png
```

<DiagramFigure :src="figure2" :width="504"
  alt="Payment gateway connects to a circular ball called Approval API. Checkout connects to an open socket called Currency rates."
  caption="The ball is an interface Payment gateway provides. The open socket is one Checkout requires." />

Use `provided-interface` and `required-interface` for the two symbols.
The `connector` edges use the IDs of the owning component and the interface
node. Read each connector as an attachment to its own component. These two
interfaces describe different contracts. Model an assembly when a provided
and a compatible required interface actually meet. See the
[interface builder example](https://github.com/enricohuang/inkstick-v2/blob/main/docs/interface-realization-builder.md)
and [Composite Structure chapter](./composite-structure.md) for interface and connection details.
