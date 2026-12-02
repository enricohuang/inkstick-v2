<script setup>
import figure1 from '../docs/previews/composite-ports.png';
</script>

# Composite Structure diagrams

Use a Composite Structure diagram when the route through parts matters. A parcel Sorter receives a scan at its boundary and passes it through an inspection part to a routing part.

## Route a scan through owned ports

Run the command from the [built checkout](./quickstart.md). This family uses the drawing JSON model.

<<< ../examples/composite-ports.json

```sh
node dist/cli.js render examples/composite-ports.json --renderer inkstick --scale 2 --no-metadata -o output/composite-ports.png
```

<DiagramFigure :src="figure1"
  alt="The Parcel feed output connects to the Sorter intake port. A line inside Sorter delegates to its inspection part, which connects to the routing part."
  caption="Trace the scan from the exterior feed to the public intake, then to the two parts inside the Sorter." />

Each part declares `parent: "Sort"` and draws inside the Sorter.
`ports` defines an ID local to its owner. In an edge, use `owner.port`
to select the square port rather than its surrounding box.
`Sort.input` and `Inspect.input` thus refer to different ports.
A port's `side` controls the attachment side when the layout draws it.

The outer `connector` ends at the public intake. The `delegation` edge
ties that intake to the internal inspection part. The last `connector`
links inspection output to routing input. Assembly can describe a
connection between roles inside a structured classifier.
[OMG UML 2.5.1 Chapter 11](https://www.omg.org/spec/UML/2.5.1/PDF) ·
[Port and connector authoring](https://github.com/enricohuang/inkstick-v2/blob/main/docs/boundary-ports.md)
