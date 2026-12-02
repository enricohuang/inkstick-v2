<script setup>
import intake from '../docs/previews/composite-intake.png';
import interior from '../docs/previews/composite-ports.png';
</script>

# Composite Structure diagrams

Where does a scan enter the sorter, and which part can handle it next?
A Composite Structure diagram opens up a structured box and shows the
parts and connections inside it. The small squares on the boxes are
**ports**, or named connection points.

**Overview** · [Syntax reference](./diagrams/composite-structure/syntax.md) · [Examples and use cases](./diagrams/composite-structure/examples.md)

## Connect two ports

Start with Parcel feed on the left. Its output is the square marked
**scanned parcel**. Follow the line to the intake square owned by Sorter.
The two boxes each have a connection point for a particular role.

<DiagramFigure :src="intake" :width="600"
  alt="A line connects the scanned parcel port on Parcel feed to the parcel intake port on Sorter."
  caption="Follow the line between the small squares attached to the two owners." />

[Run the port connection example](./diagrams/composite-structure/examples.md#connect-two-ports).

## Route a scan through owned ports

Sorter now contains inspection and routing parts. Start again at the
outer intake square. The line from that square to the inspection part's
input shows **delegation**, a connection from the owner's boundary to
a part inside. Follow the next connector to the routing part.

<DiagramFigure :src="interior"
  alt="The external Parcel feed meets the Sorter intake. Inside Sorter, the intake line reaches the inspection part, which connects to the routing part."
  caption="First cross the Sorter boundary, then trace the connections within it." />

The connectors show which parts are wired together. Use a
[Sequence diagram](./sequence.md) to show a particular exchange across
those connections, or a [Component diagram](./component.md) to show
the contracts between whole software units.
[Run the internal routing example](./diagrams/composite-structure/examples.md#route-a-scan-through-owned-ports).
[OMG UML 2.5.1 §§11.2–11.3](https://www.omg.org/spec/UML/2.5.1/PDF)

## Check your reading

When a parcel reaches the sorter boundary, which internal part receives it first?

::: details Read the answer
Start at the intake square on Sorter and follow the delegation line to the input on inspection. The next connector runs from the inspection output to the routing input.
:::
