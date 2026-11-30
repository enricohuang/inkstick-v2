# Verify an external Graphviz executable

Pass the literal path or program name of a local Graphviz installation to
`checkGraphviz`. The check runs the program's version query and a real
`dot -Tplain` layout of two boxes. `graphvizProcessIdentity` returns the
resolved invocation path, real path and executable hash.

```sh
node examples/check-external-graphviz.mjs /usr/bin/dot
```

The caller can set `timeoutMs`, `maxOutputBytes` and an optional `cacheKey`
for wrapper dependencies. `fallback: 'available'` tries the installed
`dot` and then bundled Graphviz if the requested executable is unavailable.
The runtime reports failures from an executable that it did start.

[Runnable check](../examples/check-external-graphviz.mjs) · [Graphviz command line](https://graphviz.org/doc/info/command.html) · [Graphviz plain output](https://graphviz.org/docs/outputs/plain/)

## Render with a local installation

Select `layoutOptions.engine: "graphviz"` in the model. Supply the
executable in the host's `RenderOptions.graphviz`. Only numeric box
measurements and generated identities are passed to the process.
Inkstick uses the returned positions with its own UML relationships,
measured captions, ports, and drawing styles.

```sh
node examples/native-graphviz-warehouse.mjs /usr/bin/dot excalidraw > loading-bay.svg
```

[Runnable example](../examples/native-graphviz-warehouse.mjs) · [Measured provider options](graph-layout-options.md)

## Configure the CLI

```sh
node dist/cli.js check-graphviz --dot-path /usr/bin/dot --json
node dist/cli.js render examples/class.ink --dot-path /usr/bin/dot -o class.svg
```

`--dot-path` or `GRAPHVIZ_DOT` sets a default provider for a structural
source or canonical graph. An explicit structural ELK or Smetana choice
has precedence. `vizjs` selects the bundled runtime. `-graphvizdot` and
`--graphvizdot` are the native aliases. `--strict-graphviz` requires the
requested executable. `--graphviz-timeout` limits one call in seconds.

[PlantUML Graphviz command selection](https://plantuml.com/graphviz-dot)

## Configure the stdio server

```sh
node dist/mcp-cli.js --dot-path /usr/bin/dot --graphviz-timeout 30
```

A hosting application can pass `{ graphviz: { executable } }` to
`createDiagramServer`. Diagram inputs continue to choose the logical
provider with `layoutOptions.engine: "graphviz"` or `!pragma layout vizjs`.
Server discovery reports availability and keeps executable paths in host
configuration. The stdio launcher also accepts `GRAPHVIZ_DOT` and the
`vizjs` value for bundled execution.
