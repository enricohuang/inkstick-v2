# Inspect a layout trace

Use `exportOptions.layoutTrace: true` in canonical JSON or
`.traceLayout()` on the graph builder. The SDK's `render` result returns
passive artifacts for the final layout, final SVG and actual ELK passes.
`describeLayoutTrace` turns the artifact texts into byte counts and
SHA-256 digests for a compact manifest.

```sh
node examples/check-layout-trace.mjs > trace.json
```

Each responsive appearance has its own trace scope. Provider inputs and
outputs keep their original units. The final layout is in logical SVG
units and is available even for drawings that have no engine pass.

[Runnable example](../examples/check-layout-trace.mjs) · [ELK Layered](https://eclipse.dev/elk/reference/algorithms/org-eclipse-elk-layered.html)

Graphviz passes retain the exact measured DOT and provider SVG. A native
Graphviz executable also returns its raw plain output. Smetana retains
its numeric bridge protocol, raw positions, and coordinate reflection
when a layout is reversed. These receipts let you inspect provider
measurements separately from the rendered UML drawing.

[Graphviz DOT](https://graphviz.org/doc/info/lang.html) · [Graphviz plain output](https://graphviz.org/docs/outputs/plain/) · [Smetana bridge](smetana.md)

## Request a trace in compact source

`!pragma svek_trace on` enables the receipt for structural sources. The
last declaration wins. Bare and `true` also enable it, while `off` and
`false` disable it. Sequence, Timing, modern Activity and explicit ELK
or Smetana sources keep this switch inactive. Canonical tracing remains
available when using those providers directly.

[Runnable compact example](../examples/source-layout-trace.ink) · [PlantUML layout switches](https://plantuml.com/layout-engines)

## Save the artifacts from the CLI

```sh
node dist/cli.js render examples/source-layout-trace.ink -o dispatch.svg
```

The artifacts and `trace.json` are written in `dispatch.svg.trace/`.
With SVG sent to stdout, the trace goes in `inkstick.trace/` in the
working directory. `-Psvek_trace=on` supplies the source pragma through
the CLI. Tracing measures the scene even if `--skip-fresh` is supplied.
Selected pages reuse the whole-scene layout trace.

## Read artifacts from MCP

Pass the same canonical option or compact pragma to `inkstick_render`.
Read `layoutTraces` in the structured result, then resolve each manifest
entry against its `baseUri` in the resource list. The `layoutTrace`
field on an output identifies its manifest. Several pages of one view
can reference the same trace.
