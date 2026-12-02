<script setup>
import figure1 from '../../../docs/previews/composite-ports.png';
import intakeFigure from '../../../docs/previews/composite-intake.png';
</script>

# Composite Structure diagrams — Examples and use cases

[Overview](../../composite-structure.md) · [Syntax reference](./syntax.md) · **Examples**

- [Join two components at named ports](#connect-two-ports)
- [Route a scan from a boundary to an internal part](#route-a-scan-through-owned-ports)

Run the commands from the root of the [built checkout](../../quickstart.md).

## Connect two ports

A **port**
is a named connection point on a box, drawn here as a small square.
Find the two port declarations in the JSON. Feed has an `output` port
and Sort has an `input` port. The single edge ties those ports together.

<<< ../../../examples/composite-intake.json

```sh
node dist/cli.js render examples/composite-intake.json --renderer inkstick --scale 2 --no-metadata -o output/composite-intake.png
```

<DiagramFigure :src="intakeFigure" :width="600"
  alt="One line connects the square output on Parcel feed to the square input on Sorter."
  caption="The line ends at the squares on the two boxes." />

Read `Feed.output` as “the output port belonging to Feed.” The word
before the dot is the box's ID. The word after it is a port ID local to
that box. Another box can have a port with the same local name.

## Route a scan through owned ports

The next drawing opens the sorter to show its two internal parts.

<DiagramFigure :src="figure1"
  alt="The Parcel feed output connects to the Sorter intake port. A line inside Sorter delegates to its inspection part, which connects to the routing part."
  caption="Trace the scan from the exterior feed to the public intake, then to the two parts inside the Sorter." />

Follow the edges in order.

1. `Feed.output` connects to `Sort.input`, the public intake.
2. `Sort.input` delegates to `Inspect.input` inside. This **delegation**
   passes the connection from the outside boundary to a part.
3. `Inspect.output` connects to `Route.input`, the next part.

In the source below, `parent: "Sort"` puts the inspection and routing
parts inside the Sorter. Read each port ID with its owner. For example,
`Sort.input` and `Inspect.input` are different ports even though both
use the local ID `input`. The `side` field controls where each port attaches.

<<< ../../../examples/composite-ports.json

```sh
node dist/cli.js render examples/composite-ports.json --renderer inkstick --scale 2 --no-metadata -o output/composite-ports.png
```

For the software units and contracts involved, see [Component diagrams](../../component.md).
[OMG UML 2.5.1 Chapter 11](https://www.omg.org/spec/UML/2.5.1/PDF) ·
[Port and connector authoring](https://github.com/enricohuang/inkstick-v2/blob/main/docs/boundary-ports.md)
