# Control graph spacing

Read `textCapabilities.layoutEngines`, `graphSpacing`, and
`graphRouting` in the SDK to discover the measured providers, gaps,
and route modes. MCP also exposes these under
`inkstick_notations.graph.layoutOptions`. See the separate controls for
[layout groups](layout-groups.md), [edge ranking](edge-ranking.md), and
[layout traces](layout-tracing.md).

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

Choose the shape of a connector with [graph edge routing](edge-routing.md).

## Graph proportions

Set `layoutOptions.aspectRatio` to a preferred width divided by height.
The layout adds space around and between measured bodies and retains
the fonts, text boxes, and ports. Containing frames expand with their
contents. A single standalone body keeps its natural proportions.

```js
import { diagram, renderSvg } from '@inkstick/core';

const dispatch = diagram('class').aspectRatio(16, 9)
  .class('Request')
  .class('Receipt')
  .connect('Request', 'Receipt', 'dependency');

await renderSvg(dispatch);
```

Run `npm run examples -- wide-graph-layout` for a
[wide nested dispatch drawing](../examples/wide-graph-layout.json).
[Graphviz ratio attribute](https://graphviz.org/docs/attrs/ratio/).

In compact source, `!pragma ratio 0.5` asks for a wide graph.
This spelling follows DOT's height divided by width convention. The
last ratio setting applies to the entire structural diagram. Quote
scientific notation such as `"1e-1"` to keep its numeric value.
The legacy `aspect` pragma and `ratio` with explicit native ELK or
Smetana settings produce a located warning.

Run `npm run examples -- source-graph-aspect` for a
[wide inspection route](../examples/source-graph-aspect.ink).
[PlantUML Layout Engines and Options](https://plantuml.com/layout-engines).

## Set gaps in source

Global `skinparam nodesep N` and `skinparam ranksep N` set the same two
options in structural source. The final unqualified value applies.
Use a positive integer for an explicit minimum, or zero for the source
default. Sequence and Timing keep their own layout.

```sh
node dist/cli.js render examples/source-graph-spacing.ink -o dispatch.svg
```

[Runnable compact source](../examples/source-graph-spacing.ink) · [PlantUML color examples with graph gaps](https://plantuml.com/color#plantuml-colors)

## Orient the whole sheet

Use `left to right direction` or `top to bottom direction` in a
structural document. The last declaration sets the sheet frame.
Explicit directional hints follow that frame and association ends
retain their semantic direction.

```sh
node dist/cli.js render examples/source-sheet-direction.ink -o loading.svg
```

[Runnable sheet orientation](../examples/source-sheet-direction.ink) · [PlantUML Class orientation](https://plantuml.com/class-diagram#3530c544ab82f199)

## Inspect the bundled Graphviz runtime

Run the SDK check to verify Graphviz version and its JSON layout plugin
without calling a system executable.

```sh
node examples/check-graphviz.mjs
```

[Runnable runtime check](../examples/check-graphviz.mjs) · [Graphviz JSON output](https://graphviz.org/docs/outputs/json/)

## Choose the measured provider

Use `layoutOptions.engine` in a graph model or `.layoutEngine('graphviz')`
on a graph builder. The default is `elk`. Graphviz uses the bundled Viz.js
runtime for ordinary and contained sheets. Port captions reserve their
measured size and connectors attach to the authored side or fixed row. Both drawing styles measure the
same authored fields and retain the same semantic relationships.

```sh
node examples/graphviz-warehouse.mjs > warehouse.svg
node examples/graphviz-warehouse.mjs excalidraw > warehouse-sketch.svg
```

[Runnable warehouse graph](../examples/graphviz-warehouse.mjs) · [Graphviz dot](https://graphviz.org/docs/layouts/dot/)

A contained sheet measures the child scope before laying out its parent.
A relationship that crosses the scope boundary still starts and ends at
its authored classifiers.

```sh
node examples/graphviz-compound-warehouse.mjs > warehouse-scopes.svg
```

[Runnable compound warehouse graph](../examples/graphviz-compound-warehouse.mjs)

```sh
node examples/graphviz-warehouse-ports.mjs > warehouse-ports.svg
```

[Runnable connector with measured ports](../examples/graphviz-warehouse-ports.mjs)

Ordered State regions and workflow lanes retain their authored boundary
order. Graphviz places units within each State region and establishes
ranks for workflow cells. The shared render pass draws the separators,
attaches the transition ends, and routes flows across the lanes.

```sh
node examples/graphviz-behavioral-sheets.mjs state > regions.svg
node examples/graphviz-behavioral-sheets.mjs activity excalidraw > lanes.svg
```

[Runnable behavioral sheets](../examples/graphviz-behavioral-sheets.mjs)

## Select a provider in compact source

`!pragma layout vizjs` chooses bundled Graphviz. `!pragma layout elk`
chooses ELK and takes precedence when multiple engine names occur. The
[host-supplied Smetana provider](smetana.md#render-a-measured-graph) takes
precedence over VizJs. Sequence, Timing,
and modern Activity keep their native source layout. The compiler retains
the physical source location of the active selection, including includes.

```sh
node dist/cli.js validate examples/source-layout-engine.ink
node dist/cli.js render examples/source-layout-engine.ink -o dispatch.svg
```

[Runnable source selection](../examples/source-layout-engine.ink) · [PlantUML layout engines](https://plantuml.com/layout-engines)

## Set CLI source defaults

Pass `-Playout=vizjs` or `--pragma layout=elk` after the source file.
`-Sranksep=76` supplies a locked skin parameter. For duplicate keys the
first flag sets the position and the final value wins. These defaults
run after configuration files and before each source document body.

```sh
node dist/cli.js render examples/class.ink -Playout=vizjs -Sranksep=76 -o class-dot.svg
```

[PlantUML command line](https://plantuml.com/command-line)

## Share measured classifier body widths

`layoutOptions.uniformClassifierWidth` gives boxed type classifiers the
largest measured body width in the authored view. Removed classifiers can
supply the width. Objects and compact symbols keep their own footprints,
and templates keep their measured overhang.

```sh
node examples/uniform-classifier-widths.mjs > classifier-widths.svg
```

[Runnable classifier comparison](../examples/uniform-classifier-widths.mjs) · [PlantUML layout options](https://plantuml.com/layout-engines)

Compact source enables the same measurement with `skinparam sameClassWidth
true`. A final global `false` restores natural body widths. The compiler
preserves the originating value when an include supplies the setting.

```sh
node dist/cli.js render examples/source-uniform-classifier-width.ink -o uniform.svg
```

[Runnable compact classifier widths](../examples/source-uniform-classifier-width.ink)

## Reserve a minimum box width

Set `style.minimumWidth` on a graph element or Sequence participant.
The measured box grows when the requested width is larger than its
natural size. Caption measurements and stroke widths are independent.
Template signatures keep their separate overhang.

```sh
node examples/minimum-measured-width.mjs class > intake.svg
node examples/minimum-measured-width.mjs sequence excalidraw > arrival.svg
```

[Runnable minimum width examples](../examples/minimum-measured-width.mjs)

`skinparam minClassWidth 285` supplies a measured width to the supported
source box and participant roles. A stereotype qualifier narrows its
scope. The compiler reports normalized spellings and keeps the original
source value location.

```sh
node dist/cli.js render examples/source-minimum-measured-width.ink -o depot.svg
```

[Runnable compact minimum width](../examples/source-minimum-measured-width.ink)
