# Control graph spacing

Set `layoutOptions.nodeSpacing` for the minimum gap between nodes within
the same layer. Set `layoutOptions.rankSpacing` for the minimum gap
between layers. These values are logical drawing units. The same
canonical model can be drawn in both renderers. Routing and compact
interface geometry can require additional clearance.

```sh
node examples/graph-spacing.mjs > dispatch.svg
node examples/graph-spacing.mjs excalidraw > dispatch-sketch.svg
```

[Runnable spacing example](../examples/graph-spacing.mjs) · [ELK Layered spacing](https://eclipse.dev/elk/reference/options/org-eclipse-elk-layered-spacing-nodeNodeBetweenLayers.html)

## Set gaps in source

Global `skinparam nodesep N` and `skinparam ranksep N` set the same two
options in structural source. The final unqualified value applies.
Use a positive integer for an explicit minimum, or zero for the source
default. Sequence and Timing keep their own layout.

```sh
node dist/cli.js render examples/source-graph-spacing.ink -o dispatch.svg
```

[Runnable compact source](../examples/source-graph-spacing.ink) · [PlantUML color examples with graph gaps](https://plantuml.com/color#plantuml-colors)
