# Verify an external Smetana runtime

Pass a local runtime JAR explicitly. The SDK check runs a measured
layout through the included Java bridge and returns the Java, runtime,
and bridge identities. Java 11 or newer is needed for the check.

```sh
node examples/check-smetana.mjs /tools/plantuml-mit.jar
```

[Runnable check](../examples/check-smetana.mjs) · [Public Smetana guide](https://plantuml.com/smetana02)

Rebuild the bridge using a local JDK and the exact runtime identified in
[bridge provenance](../assets/inkstick-smetana-bridge.json).

```sh
python3 scripts/build-smetana-bridge.py /tools/plantuml-mit.jar
```

[Java bridge source](../src/native/smetana/InkstickSmetanaBridge.java) · [Third-party notices](../THIRD_PARTY_NOTICES.md#optional-external-smetana-runtime)

## Render a measured graph

Select `layoutOptions.engine: "smetana"` in versioned JSON,
`.layoutEngine('smetana')` in the builder, or `!pragma layout smetana`
in structural source. Explicit ELK takes precedence over Smetana, and
Smetana takes precedence over VizJs. `RenderOptions.smetana` supplies the
native path separately from the diagram. Measured boxes and caption
reservations cross the bridge. Inkstick routes and draws the diagram.

```sh
node examples/smetana-warehouse.mjs /tools/plantuml-mit.jar > warehouse.svg
```

[Runnable layout](../examples/smetana-warehouse.mjs) · [Provider options](graph-layout-options.md)

## Check and render from the CLI

```sh
node dist/cli.js check-smetana --smetana-jar /tools/plantuml-mit.jar --json
node dist/cli.js render examples/smetana-source.ink --smetana-jar /tools/plantuml-mit.jar -o handoff.svg
```

`INKSTICK_SMETANA_JAR` supplies the default path. Set `--java-path` if the
required Java installation is outside `PATH`. `--smetana-timeout` limits
one measured packing call in seconds. Freshness receipts include the
selected runtime, bridge and Java identities in their engine hash.

[Runnable compact input](../examples/smetana-source.ink)

## Configure the stdio server

```sh
node dist/mcp-cli.js --smetana-jar /tools/plantuml-mit.jar
```

Send the [compact source example](../examples/smetana-source.ink) as the
`diagram` argument to `inkstick_render`. An application hosting the
server can pass `{ smetana: { jar } }` to `createDiagramServer`. Startup
uses the same environment fallback, Java path, and timeout as the CLI.
The tool schema carries only the diagram, provider selection and
ordinary presentation arguments.

When a selected runtime is unavailable, the rendering diagnostic points to
its originating `!pragma layout` line, including a supplied source module.
