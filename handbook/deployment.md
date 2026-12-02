<script setup>
import figure1 from '../docs/previews/deployment-text.png';
</script>

# Deployment diagrams

Where does the tracking service run, and which machine does it talk to?
A Deployment diagram shows the computers or other **devices**, what
software and files live on them, and how the devices communicate.

## Place a tracking service on an edge device

Run the command from the [built checkout](./quickstart.md).

<<< ../examples/deployment.ink

```sh
node dist/cli.js render examples/deployment.ink --renderer inkstick --scale 2 --no-metadata -o output/deployment-text.png
```

<DiagramFigure :src="figure1" :width="620"
  alt="Edge computer contains JavaScript runtime. That runtime contains tracking.tgz, which contains its manifest. A secure channel connects Edge computer and Tracking store."
  caption="The nested nodes locate the runtime and artifacts. The solid channel joins the two devices." />

Start at Edge computer and read inward through the nested boxes.

1. The outer `node` is the device that hosts the service.
2. JavaScript runtime is an **execution environment**, a place software
   can run. `<<executionEnvironment>>` gives the nested node that kind.
3. An `artifact` represents a file or deliverable. Braces put
   `tracking.tgz` inside the runtime and `manifest.json` inside the archive.

Now follow the line labeled **secure channel** from Edge computer to
Tracking store. The solid `Edge -- Store` line compiles as an association.
A separate dashed arrow points from the migration file to the store.
This source spelling compiles it as a dependency captioned `«deploy»`.
Use a [Component diagram](./component.md) to focus on the software's
responsibilities and interfaces. The edition guide covers explicit
deployment bindings.
[OMG UML 2.5.1 Chapter 19](https://www.omg.org/spec/UML/2.5.1/PDF) ·
[PlantUML-compatible Deployment spelling](https://plantuml.com/deployment-diagram) ·
[UML edition guide](https://github.com/enricohuang/inkstick-v2/blob/main/docs/uml-editions.md)
