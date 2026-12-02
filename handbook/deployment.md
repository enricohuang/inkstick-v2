<script setup>
import figure1 from '../docs/previews/deployment-text.png';
</script>

# Deployment diagrams

Use a Deployment diagram to locate software artifacts on devices and execution environments. In this example an edge computer runs a tracking service and communicates with its data store.

## Place a tracking service on an edge device

Run the command from the [built checkout](./quickstart.md).

<<< ../examples/deployment.ink

```sh
node dist/cli.js render examples/deployment.ink --renderer inkstick --scale 2 --no-metadata -o output/deployment-text.png
```

<DiagramFigure :src="figure1" :width="620"
  alt="Edge computer contains JavaScript runtime. That runtime contains tracking.tgz, which contains its manifest. A secure channel connects Edge computer and Tracking store."
  caption="The nested nodes locate the runtime and artifacts. The solid channel joins the two devices." />

A `node` declares the device in this source. The
`<<executionEnvironment>>` marker on Runtime gives the nested node the
execution-environment kind. `artifact` gives a file or deliverable its own
shape. Braces set the visual parent, so the manifest is inside the service
artifact, which is inside the runtime.

The solid `Edge -- Store` line compiles as an association and carries
the channel caption. The dashed arrow starts at Migration and points to
Store. In this source spelling the compiler represents it as a dependency
captioned `«deploy»`. See the edition guide for supported explicit native
role and binding checks.
[OMG UML 2.5.1 Chapter 19](https://www.omg.org/spec/UML/2.5.1/PDF) ·
[PlantUML-compatible Deployment spelling](https://plantuml.com/deployment-diagram) ·
[UML edition guide](https://github.com/enricohuang/inkstick-v2/blob/main/docs/uml-editions.md)
