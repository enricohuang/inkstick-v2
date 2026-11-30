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
