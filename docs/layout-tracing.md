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
