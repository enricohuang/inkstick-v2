<script setup>
import figure1 from '../docs/previews/interaction-overview.png';
</script>

# Interaction Overview diagrams

Use an Interaction Overview diagram to show how several interactions fit into a larger scenario. In this reservation workflow, availability lookup is one interaction and confirmation is another.

## Coordinate lookup and confirmation

Run the command from the [built checkout](./quickstart.md). The JSON input names two interaction uses and their control flows.

<<< ../examples/interaction-overview.json

```sh
node dist/cli.js render examples/interaction-overview.json --renderer inkstick --scale 2 --no-metadata -o output/interaction-overview.png
```

<DiagramFigure :src="figure1" :width="490"
  alt="An initial mark leads to a ref frame for Look up availability. The reservation decision loops to that frame on retry or reaches Send confirmation and the final mark on accepted."
  caption="Follow the arrows from the initial dot. The decision either returns to availability lookup or continues to confirmation." />

Each node with `kind: "interaction"` draws a frame with a `ref` tab.
The label identifies the interaction being used, and the node ID is
its endpoint in this overview. The `decision` node supplies the question
the diagram displays. Both outgoing edges from Ready are `control-flow`
edges, and each has an explicit `guard`.

The `retry` edge points to Search, so it loops back to the first frame.
The `accepted` edge points to Confirm, which then points to the final
mark. Use a [Sequence diagram](./sequence.md) when you need the messages
inside a single interaction and an [Activity diagram](./activity.md)
for action-level workflow notation.
[OMG UML 2.5.1 §§17.7 and 17.10](https://www.omg.org/spec/UML/2.5.1/PDF)
